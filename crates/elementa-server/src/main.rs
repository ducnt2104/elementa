use elementa_server::build_app;
use elementa_server::config::ServerConfig;
use std::net::SocketAddr;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();

    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("elementa_server=info,tower_http=info")),
        )
        .init();

    let config = ServerConfig::from_env();
    let port = config.port;

    let (app, state) = match build_app(config).await {
        Ok(built) => built,
        Err(err) => {
            tracing::error!(error = %err, "Failed to initialize ELEMENTA server");
            std::process::exit(1);
        }
    };

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!(
        %addr,
        storage = state.store.backend_name(),
        gemini_keys = state.gemini_pool.len(),
        "ELEMENTA v4.0 Rust server listening"
    );

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    .expect("HTTP server exited unexpectedly");
}
