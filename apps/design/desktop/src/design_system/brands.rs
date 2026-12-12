//! Open Design's brand systems: `design-systems/<id>/{DESIGN.md, tokens.css, manifest.json}`.

use std::path::{Path, PathBuf};

use super::{BrandInfo, BrandSystem, DesignSystemError};

/// Where the catalog is vendored, below the repository root.
const VENDORED_CATALOG: &str = "vendor/open-design/design-systems";
/// Names another catalog folder for development, when the vendored one is not there yet.
const CATALOG_ENV: &str = "OPEN_DESIGN_DIR";

/// The catalog folder: `OPEN_DESIGN_DIR` when set, else the vendored one in the repository.
pub fn catalog_dir() -> PathBuf {
    match std::env::var_os(CATALOG_ENV).filter(|value| !value.is_empty()) {
        Some(dir) => PathBuf::from(dir),
        None => super::builder::repo_root()
            .map(|root| root.join(VENDORED_CATALOG))
            .unwrap_or_default(),
    }
}

/// A brand id as the catalog spells it: lower-case ASCII, digits, and hyphens. Anything else, such
/// as a path, is refused before it reaches the file system; `_schema` is not a brand.
pub fn is_brand_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !id.starts_with('-')
}

fn read_text(path: &Path) -> Option<String> {
    std::fs::read_to_string(path).ok()
}

/// The first `# ` heading of a `DESIGN.md` with Open Design's "Design System Inspired by" lead
/// removed, and its `> Category:` line.
fn markdown_info(design_md: &str) -> (Option<String>, Option<String>) {
    let name = design_md
        .lines()
        .find_map(|line| line.strip_prefix("# "))
        .map(|title| {
            let title = title.trim();
            title
                .strip_prefix("Design System Inspired by ")
                .or_else(|| title.strip_prefix("Design System "))
                .unwrap_or(title)
                .trim()
                .to_owned()
        })
        .filter(|name| !name.is_empty());
    let category = design_md
        .lines()
        .find_map(|line| line.strip_prefix("> Category:"))
        .map(|text| text.trim().to_owned())
        .filter(|text| !text.is_empty());
    (name, category)
}

fn info(dir: &Path, id: &str, design_md: &str) -> BrandInfo {
    let manifest: Option<serde_json::Value> =
        read_text(&dir.join("manifest.json")).and_then(|text| serde_json::from_str(&text).ok());
    let from_manifest = |key: &str| {
        manifest
            .as_ref()
            .and_then(|value| value.get(key))
            .and_then(serde_json::Value::as_str)
            .map(str::to_owned)
    };
    let (md_name, md_category) = markdown_info(design_md);
    BrandInfo {
        id: id.to_owned(),
        name: from_manifest("name")
            .or(md_name)
            .unwrap_or_else(|| id.to_owned()),
        category: from_manifest("category").or(md_category),
    }
}

/// The brands in `catalog`, by name: every folder that holds a `DESIGN.md`.
pub fn list(catalog: &Path) -> Result<Vec<BrandInfo>, DesignSystemError> {
    let entries = std::fs::read_dir(catalog).map_err(|e| {
        DesignSystemError::Unavailable(format!(
            "The design systems folder {} cannot be read: {e}",
            catalog.display()
        ))
    })?;
    let mut brands: Vec<BrandInfo> = entries
        .flatten()
        .filter_map(|entry| {
            let id = entry.file_name().into_string().ok()?;
            if !is_brand_id(&id) || !entry.file_type().ok()?.is_dir() {
                return None;
            }
            let design_md = read_text(&entry.path().join("DESIGN.md"))?;
            Some(info(&entry.path(), &id, &design_md))
        })
        .collect();
    brands.sort_by_key(|brand| brand.name.to_lowercase());
    Ok(brands)
}

/// One brand's files; `tokens.css` is optional, as older catalog folders hold only `DESIGN.md`.
pub fn read(catalog: &Path, id: &str) -> Result<BrandSystem, DesignSystemError> {
    if !is_brand_id(id) {
        return Err(DesignSystemError::BrandNotFound(id.to_owned()));
    }
    let dir = catalog.join(id);
    let design_md = read_text(&dir.join("DESIGN.md"))
        .ok_or_else(|| DesignSystemError::BrandNotFound(id.to_owned()))?;
    Ok(BrandSystem {
        info: info(&dir, id, &design_md),
        tokens_css: read_text(&dir.join("tokens.css")),
        design_md,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn catalog() -> tempfile::TempDir {
        let dir = tempfile::tempdir().expect("tempdir");
        let acme = dir.path().join("acme");
        std::fs::create_dir_all(&acme).expect("acme");
        std::fs::write(
            acme.join("DESIGN.md"),
            "# Design System Inspired by Acme\n\n> Category: SaaS\n",
        )
        .expect("design");
        std::fs::write(acme.join("tokens.css"), ":root { --accent: #fff; }").expect("tokens");
        let legacy = dir.path().join("zed");
        std::fs::create_dir_all(&legacy).expect("zed");
        std::fs::write(legacy.join("DESIGN.md"), "# Zed\n").expect("design");
        std::fs::write(
            legacy.join("manifest.json"),
            r#"{"id":"zed","name":"Zed Editor","category":"Tools"}"#,
        )
        .expect("manifest");
        std::fs::create_dir_all(dir.path().join("_schema")).expect("schema");
        std::fs::write(dir.path().join("_schema/DESIGN.md"), "# no\n").expect("schema md");
        std::fs::create_dir_all(dir.path().join("empty")).expect("empty");
        std::fs::write(dir.path().join("README.md"), "readme").expect("readme");
        dir
    }

    #[test]
    fn lists_folders_with_a_design_md_by_name() {
        let dir = catalog();
        let brands = list(dir.path()).expect("list");
        assert_eq!(
            brands,
            vec![
                BrandInfo {
                    id: "acme".into(),
                    name: "Acme".into(),
                    category: Some("SaaS".into())
                },
                BrandInfo {
                    id: "zed".into(),
                    name: "Zed Editor".into(),
                    category: Some("Tools".into())
                },
            ]
        );
    }

    #[test]
    fn reads_a_brand_with_and_without_tokens() {
        let dir = catalog();
        let acme = read(dir.path(), "acme").expect("acme");
        assert_eq!(
            acme.tokens_css.as_deref(),
            Some(":root { --accent: #fff; }")
        );
        assert!(acme.design_md.contains("Inspired by Acme"));
        assert_eq!(read(dir.path(), "zed").expect("zed").tokens_css, None);
    }

    #[test]
    fn refuses_ids_that_are_paths_or_missing() {
        let dir = catalog();
        for id in ["../acme", "acme/..", "", "_schema", "-x", "Acme", "a b"] {
            assert_eq!(
                read(dir.path(), id),
                Err(DesignSystemError::BrandNotFound(id.to_owned())),
                "{id}"
            );
        }
        assert_eq!(
            read(dir.path(), "nobody"),
            Err(DesignSystemError::BrandNotFound("nobody".into()))
        );
    }

    #[test]
    fn a_missing_catalog_is_unavailable() {
        let dir = tempfile::tempdir().expect("tempdir");
        assert!(matches!(
            list(&dir.path().join("none")),
            Err(DesignSystemError::Unavailable(_))
        ));
    }
}
