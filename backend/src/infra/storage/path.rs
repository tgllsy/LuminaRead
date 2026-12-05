use std::path::{Path, PathBuf};

/// Validates and joins a user-supplied relative path under `base`, rejecting path traversal (`..`).
pub fn sanitize_path(base: &Path, relative: &str) -> Option<PathBuf> {
    let clean = relative.replace('\\', "/");
    let mut out = base.to_path_buf();
    for seg in clean.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            return None;
        }
        out.push(seg);
    }
    if base.exists() && out.exists() {
        let canon_base = base.canonicalize().ok()?;
        let canon_out = out.canonicalize().ok()?;
        if !canon_out.starts_with(&canon_base) {
            return None;
        }
    }
    Some(out)
}

/// Returns true when an identifier is safe to use as a single path segment.
pub fn is_safe_path_segment(segment: &str) -> bool {
    !segment.is_empty()
        && !segment.contains('/')
        && !segment.contains('\\')
        && !segment.contains("..")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_path_sanitization_blocks_traversal() {
        let base = PathBuf::from("/data");
        assert!(sanitize_path(&base, "../package.json").is_none());
        assert!(sanitize_path(&base, "..\\package.json").is_none());
        assert!(sanitize_path(&base, "books/../../etc/passwd").is_none());
        assert_eq!(
            sanitize_path(&base, "books/test.epub"),
            Some(PathBuf::from("/data/books/test.epub"))
        );
    }

    #[test]
    fn test_is_safe_path_segment() {
        assert!(is_safe_path_segment("book-123_abc"));
        assert!(!is_safe_path_segment(""));
        assert!(!is_safe_path_segment("../secret"));
        assert!(!is_safe_path_segment("a/b"));
        assert!(!is_safe_path_segment("a\\b"));
    }
}
