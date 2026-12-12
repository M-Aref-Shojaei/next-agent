//! Direction and prototype previews on an origin of their own, `odpreview:`.
//!
//! A `srcdoc`, `data:` or `blob:` frame takes the editor's policy as well as its own, and the
//! editor's `script-src` (with the nonces and hashes Tauri adds in a build) allows no inline
//! script, so a preview's scripts would never run in the packaged app. A frame from another
//! origin has only the policy its response names. The editor hands a preview's HTML over with
//! `preview_put` and frames `odpreview://localhost/<id>` (`http://odpreview.localhost/<id>` on
//! Windows); the response carries the preview's own policy. The frame stays sandboxed
//! (`allow-scripts`, no `allow-same-origin`), so it runs in an opaque origin either way.

use std::collections::VecDeque;
use std::sync::Arc;

use parking_lot::Mutex;
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{Runtime, State, Webview};

/// The URI scheme the previews are served on.
pub const SCHEME: &str = "odpreview";

/// The preview's policy, as `PREVIEW_CSP` in `src/app/directions/preview.ts` gives it; a test
/// there checks the two match.
pub const PREVIEW_CSP: &str = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";

/// The header policy adds `sandbox`, so the page runs in an opaque origin even where it is framed
/// or opened without the iframe's `sandbox` attribute.
pub const RESPONSE_CSP_EXTRA: &str = "; sandbox allow-scripts";

/// The most previews kept, and the most bytes they hold together. A full store refuses a new
/// one rather than dropping one that may still be on screen; the editor then falls back to
/// `srcdoc`. The editor drops each preview it stops showing, and a reload clears them all.
const MAX_DOCS: usize = 256;
const MAX_TOTAL_BYTES: usize = 128 * 1024 * 1024;
/// The largest preview taken.
const MAX_DOC_BYTES: usize = 16 * 1024 * 1024;

/// The previews the editor handed over, oldest first.
#[derive(Default)]
pub struct PreviewStore {
    docs: Mutex<VecDeque<(String, Arc<String>)>>,
}

impl PreviewStore {
    /// Keeps `html` under a new id and returns the id.
    pub fn put(&self, html: String) -> Result<String, String> {
        if html.len() > MAX_DOC_BYTES {
            return Err("The preview is too large.".to_owned());
        }
        let mut docs = self.docs.lock();
        let total: usize = docs.iter().map(|(_, doc)| doc.len()).sum();
        if docs.len() >= MAX_DOCS || total + html.len() > MAX_TOTAL_BYTES {
            return Err("Too many previews are open.".to_owned());
        }
        let id = new_id()?;
        docs.push_back((id.clone(), Arc::new(html)));
        Ok(id)
    }

    pub fn get(&self, id: &str) -> Option<Arc<String>> {
        self.docs
            .lock()
            .iter()
            .find(|(key, _)| key == id)
            .map(|(_, doc)| Arc::clone(doc))
    }

    pub fn drop_doc(&self, id: &str) {
        self.docs.lock().retain(|(key, _)| key != id);
    }

    /// Forgets every preview, for a page that starts afresh.
    pub fn clear(&self) {
        self.docs.lock().clear();
    }
}

fn new_id() -> Result<String, String> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|e| format!("Could not name a preview: {e}"))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// The id a request names: the path's one segment, 32 hex digits.
fn request_id(path: &str) -> Option<&str> {
    let id = path.strip_prefix('/')?;
    (id.len() == 32 && id.bytes().all(|b| b.is_ascii_hexdigit())).then_some(id)
}

/// Answers a request on the preview scheme.
pub fn respond(store: &PreviewStore, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let empty = |status: StatusCode| {
        Response::builder()
            .status(status)
            .body(Vec::new())
            .unwrap_or_default()
    };
    if request.method() != tauri::http::Method::GET {
        return empty(StatusCode::METHOD_NOT_ALLOWED);
    }
    let Some(doc) = request_id(request.uri().path()).and_then(|id| store.get(id)) else {
        return empty(StatusCode::NOT_FOUND);
    };
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(
            header::CONTENT_SECURITY_POLICY,
            format!("{PREVIEW_CSP}{RESPONSE_CSP_EXTRA}"),
        )
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::REFERRER_POLICY, "no-referrer")
        .body(doc.as_bytes().to_vec())
        .unwrap_or_else(|_| empty(StatusCode::INTERNAL_SERVER_ERROR))
}

fn editor_only<R: Runtime>(webview: &Webview<R>) -> Result<(), String> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err("Only the editor shows previews.".to_owned())
    }
}

/// Keeps a preview's HTML and returns the id to frame it by.
#[tauri::command]
pub fn preview_put<R: Runtime>(
    webview: Webview<R>,
    store: State<'_, PreviewStore>,
    html: String,
) -> Result<String, String> {
    editor_only(&webview)?;
    store.put(html)
}

/// Forgets a preview the editor no longer shows.
#[tauri::command]
pub fn preview_drop<R: Runtime>(
    webview: Webview<R>,
    store: State<'_, PreviewStore>,
    id: String,
) -> Result<(), String> {
    editor_only(&webview)?;
    store.drop_doc(&id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn get(store: &PreviewStore, uri: &str) -> Response<Vec<u8>> {
        let request = Request::builder()
            .uri(uri)
            .body(Vec::new())
            .expect("request");
        respond(store, &request)
    }

    #[test]
    fn serves_a_preview_with_its_own_policy() {
        let store = PreviewStore::default();
        let id = store.put("<p>hi</p>".to_owned()).expect("put");
        let response = get(&store, &format!("odpreview://localhost/{id}"));
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.body(), b"<p>hi</p>");
        let headers = response.headers();
        assert_eq!(
            headers[header::CONTENT_SECURITY_POLICY],
            format!("{PREVIEW_CSP}; sandbox allow-scripts").as_str()
        );
        assert_eq!(headers[header::CONTENT_TYPE], "text/html; charset=utf-8");
        assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
        assert_eq!(headers[header::CACHE_CONTROL], "no-store");
        // Windows form of the same address.
        let windows = get(&store, &format!("http://odpreview.localhost/{id}"));
        assert_eq!(windows.status(), StatusCode::OK);
    }

    #[test]
    fn answers_not_found_for_unknown_dropped_or_malformed_ids() {
        let store = PreviewStore::default();
        let id = store.put("x".to_owned()).expect("put");
        store.drop_doc(&id);
        for uri in [
            format!("odpreview://localhost/{id}"),
            "odpreview://localhost/".to_owned(),
            "odpreview://localhost/../etc/passwd".to_owned(),
            format!("odpreview://localhost/{id}/x"),
        ] {
            assert_eq!(get(&store, &uri).status(), StatusCode::NOT_FOUND, "{uri}");
        }
    }

    #[test]
    fn refuses_other_methods() {
        let store = PreviewStore::default();
        let id = store.put("x".to_owned()).expect("put");
        let request = Request::builder()
            .method("POST")
            .uri(format!("odpreview://localhost/{id}"))
            .body(Vec::new())
            .expect("request");
        assert_eq!(
            respond(&store, &request).status(),
            StatusCode::METHOD_NOT_ALLOWED
        );
    }

    #[test]
    fn ids_are_fresh_and_unguessable() {
        let store = PreviewStore::default();
        let a = store.put("a".to_owned()).expect("a");
        let b = store.put("a".to_owned()).expect("b");
        assert_ne!(a, b);
        assert_eq!(a.len(), 32);
        assert!(request_id(&format!("/{a}")).is_some());
    }

    #[test]
    fn refuses_a_new_preview_when_full_and_keeps_the_shown_ones() {
        let store = PreviewStore::default();
        let first = store.put("first".to_owned()).expect("first");
        for _ in 1..MAX_DOCS {
            store.put("doc".to_owned()).expect("doc");
        }
        assert!(store.put("one too many".to_owned()).is_err());
        assert!(store.get(&first).is_some());
        store.drop_doc(&first);
        assert!(store.put("room again".to_owned()).is_ok());
    }

    #[test]
    fn refuses_a_preview_past_the_byte_limit() {
        let store = PreviewStore::default();
        let big = "x".repeat(MAX_DOC_BYTES);
        let count = MAX_TOTAL_BYTES / MAX_DOC_BYTES;
        for _ in 0..count {
            store.put(big.clone()).expect("fits");
        }
        assert!(store.put("y".to_owned()).is_err());
    }

    #[test]
    fn clear_forgets_every_preview() {
        let store = PreviewStore::default();
        let id = store.put("x".to_owned()).expect("put");
        store.clear();
        assert!(store.get(&id).is_none());
    }

    #[test]
    fn refuses_a_preview_that_is_too_large() {
        let store = PreviewStore::default();
        assert!(store.put("x".repeat(MAX_DOC_BYTES + 1)).is_err());
    }
}
