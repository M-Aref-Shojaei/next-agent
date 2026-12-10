//! Design systems for the Design system panel: the brand systems Open Design ships, read from a
//! folder, and the builder that derives one from a project's CSS. The webview gets the text of
//! `DESIGN.md` and `tokens.css` and turns it into variables itself; nothing here writes a document.

mod brands;
mod builder;

pub(crate) use builder::{repo_root, ROOT_ENV};

use serde::Serialize;
use serde_with::SerializeDisplay;
use std::path::PathBuf;
use tauri::{AppHandle, Runtime, Webview};

/// Why a design system could not be listed, read, or built. The message starts with a code the
/// editor tells apart (`src/app/design-system/tauri.ts`), then the detail for the person.
#[derive(Debug, thiserror::Error, SerializeDisplay, PartialEq, Eq)]
pub enum DesignSystemError {
    /// The person closed the folder picker.
    #[error("no-folder")]
    NoFolder,
    #[error("builder-missing: {0}")]
    BuilderMissing(String),
    #[error("builder-failed: {0}")]
    BuilderFailed(String),
    #[error("unavailable: {0}")]
    Unavailable(String),
    #[error("brand-not-found: {0}")]
    BrandNotFound(String),
    #[error("no-css")]
    NoCss,
}

/// What the builder wrote for a project.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScannedSystem {
    /// The folder's name, which names the system.
    pub name: String,
    pub design_md: String,
    pub tokens_css: String,
}

/// A brand system in the catalog.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BrandInfo {
    pub id: String,
    pub name: String,
    pub category: Option<String>,
}

/// A brand system's files.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BrandSystem {
    #[serde(flatten)]
    pub info: BrandInfo,
    pub design_md: String,
    /// The compiled tokens, when the brand ships them: the editor reads them before `DESIGN.md`.
    pub tokens_css: Option<String>,
}

fn editor_only<R: Runtime>(webview: &Webview<R>) -> Result<(), DesignSystemError> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err(DesignSystemError::Unavailable(
            "Only the editor reads design systems.".to_owned(),
        ))
    }
}

/// Asks the person for a project folder and builds its design system with the Design Studio's
/// builder. The folder is picked here, not named by the page, so a page cannot scan another one.
#[tauri::command]
pub async fn design_system_scan<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
) -> Result<ScannedSystem, DesignSystemError> {
    editor_only(&webview)?;
    let picked = {
        use tauri_plugin_dialog::DialogExt;
        let app = app.clone();
        tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
            .await
            .map_err(|e| DesignSystemError::Unavailable(e.to_string()))?
    };
    let folder: PathBuf = picked
        .and_then(|path| path.into_path().ok())
        .ok_or(DesignSystemError::NoFolder)?;
    tauri::async_runtime::spawn_blocking(move || {
        builder::build(&folder, &builder::Setup::from_env())
    })
    .await
    .map_err(|e| DesignSystemError::Unavailable(e.to_string()))?
}

/// The brand systems in the catalog folder, by name.
#[tauri::command]
pub async fn design_system_brands<R: Runtime>(
    webview: Webview<R>,
) -> Result<Vec<BrandInfo>, DesignSystemError> {
    editor_only(&webview)?;
    tauri::async_runtime::spawn_blocking(|| brands::list(&brands::catalog_dir()))
        .await
        .map_err(|e| DesignSystemError::Unavailable(e.to_string()))?
}

/// One brand system's `DESIGN.md` and tokens.
#[tauri::command]
pub async fn design_system_brand<R: Runtime>(
    webview: Webview<R>,
    id: String,
) -> Result<BrandSystem, DesignSystemError> {
    editor_only(&webview)?;
    tauri::async_runtime::spawn_blocking(move || brands::read(&brands::catalog_dir(), &id))
        .await
        .map_err(|e| DesignSystemError::Unavailable(e.to_string()))?
}
