pub mod api;
pub mod app;
pub mod auth;
pub mod background;
pub mod backups;
pub mod config;
pub mod content;
pub mod db;
pub mod feeds;
pub mod organization;
pub mod plugins;
pub mod preferences;
pub mod realtime;
pub mod setup;
mod system_dns;
pub mod tambo;
pub mod translation;
pub mod tts;
pub mod web;

// An NSH APK has no Gradle verifier AAR. Use Rustls with Mozilla roots on
// Android, retaining hostname and chain verification and the pinned DNS path.
#[cfg(target_os = "android")]
pub fn android_tls() -> rustls::ClientConfig {
    let roots = rustls::RootCertStore::from_iter(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    rustls::ClientConfig::builder_with_provider(std::sync::Arc::new(
        rustls::crypto::ring::default_provider(),
    ))
    .with_safe_default_protocol_versions()
    .expect("ring supports TLS 1.2/1.3")
    .with_root_certificates(roots)
    .with_no_client_auth()
}

fn http_client_builder() -> reqwest::ClientBuilder {
    let client = reqwest::Client::builder();
    #[cfg(target_os = "android")]
    let client = client.tls_backend_preconfigured(android_tls());
    client
}
