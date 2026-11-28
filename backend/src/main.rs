use tokio::signal;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use luminaread::config::AppConfig;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let config = AppConfig::load();
    luminaread::config::set_global_config(config.clone());

    let default_filter = format!(
        "luminaread={},tower_http={},axum={}",
        config.log_level, config.log_level, config.log_level
    );
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| default_filter.into());
    tracing_subscriber::registry()
        .with(filter)
        .with(
            tracing_subscriber::fmt::layer()
                .with_target(true)
                .with_thread_ids(true),
        )
        .init();

    tracing::info!(
        "正在启动 LuminaRead 单文件生产服务 | 配置文件: {} | 数据目录: {} | API 前缀: {}",
        config.config_file.display(),
        config.data_dir.display(),
        config.api_prefix
    );

    luminaread::run_server_with_shutdown(config, shutdown_signal()).await?;
    tracing::info!("服务已完成资源清理并安全退出");
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(err) = signal::ctrl_c().await {
            tracing::error!(error = ?err, "无法监听 Ctrl+C 信号");
            std::future::pending::<()>().await;
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match signal::unix::signal(signal::unix::SignalKind::terminate()) {
            Ok(mut sig) => {
                sig.recv().await;
            }
            Err(err) => {
                tracing::error!(error = ?err, "无法监听 SIGTERM 信号");
                std::future::pending::<()>().await;
            }
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {
            tracing::warn!("收到 Ctrl+C (SIGINT) 中断信号，准备优雅停机...");
        },
        _ = terminate => {
            tracing::warn!("收到 SIGTERM 停机信号，准备优雅停机...");
        },
    }
}
