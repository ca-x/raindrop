mod api;
mod bridge;
mod local;
mod preferences;
mod speech;
mod sync;
use nsh_core::prelude::*;

#[native_module("raindrop-desktop/native")]
fn native(registry: &mut Registry) {
    registry.module::<Reader>();
}

#[module]
/// The local library and optional subscription exchange.
pub struct Reader;

#[module]
impl Reader {
    /// Execute a local reader action off the UI thread.
    pub async fn command(action: String, payload: String) -> String {
        bridge::command(action, payload).await
    }
}
#[cfg(feature = "standalone")]
pub fn ui_sets() -> Vec<Registry> {
    vec![
        nsh_base::registry(),
        registry(),
        nsh_icon::registry(),
        nsh_icon_kubai::registry(),
        nsh_ui::registry(),
    ]
}

#[cfg(feature = "standalone")]
pub fn bundle() -> nsh_engine::Bundle {
    let mut bundle = nsh_engine::Bundle::source(include_str!("../.nsh/out/bundle.js").to_owned());
    let manifest: serde_json::Value =
        serde_json::from_str(include_str!("../nsh.json")).expect("NSH manifest");
    bundle = bundle
        .with_capabilities_json(Some(&manifest["capabilities"].to_string()))
        .expect("NSH capabilities");
    bundle.app_id = Some("io.github.cax.raindrop".to_owned());
    bundle
}
