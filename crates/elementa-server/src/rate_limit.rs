use crate::error::AppError;
use axum::extract::{ConnectInfo, Request, State};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use moka::future::Cache;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use std::time::Duration;

/// Pure-Rust lock-free per-IP fixed-window rate limiter backed by `moka::future::Cache`.
#[derive(Clone)]
pub struct RateLimiter {
    max_per_minute: u32,
    counters: Cache<IpAddr, Arc<AtomicU32>>,
}

impl RateLimiter {
    pub fn new(max_per_minute: u32) -> Self {
        let counters = Cache::builder()
            .max_capacity(50_000)
            .time_to_live(Duration::from_secs(60))
            .build();
        Self {
            max_per_minute: max_per_minute.max(1),
            counters,
        }
    }

    pub async fn check(&self, ip: IpAddr) -> bool {
        let counter = self
            .counters
            .get_with(ip, async { Arc::new(AtomicU32::new(0)) })
            .await;
        let current = counter.fetch_add(1, Ordering::Relaxed) + 1;
        current <= self.max_per_minute
    }
}

fn extract_client_ip(req: &Request) -> IpAddr {
    if let Some(forwarded) = req
        .headers()
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
    {
        if let Some(first) = forwarded.split(',').next() {
            if let Ok(ip) = first.trim().parse::<IpAddr>() {
                return ip;
            }
        }
    }
    if let Some(ConnectInfo(addr)) = req.extensions().get::<ConnectInfo<SocketAddr>>() {
        return addr.ip();
    }
    IpAddr::V4(Ipv4Addr::LOCALHOST)
}

pub async fn rate_limit_middleware(
    State(limiter): State<RateLimiter>,
    req: Request,
    next: Next,
) -> Response {
    if req.uri().path() == "/healthz" {
        return next.run(req).await;
    }
    let ip = extract_client_ip(&req);
    if !limiter.check(ip).await {
        return AppError::too_many_requests("Too many requests from this IP; please slow down")
            .into_response();
    }
    next.run(req).await
}
