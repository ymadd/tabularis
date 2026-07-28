use directories::ProjectDirs;
use std::path::PathBuf;

/// Validate a caller-supplied identifier that will be used as a single
/// filesystem path segment (plugin id, theme id, connection id, approval id, …).
///
/// Frontend/IPC callers are not trusted: a compromised renderer or plugin UI
/// could pass `../config` or an absolute path to escape the intended directory
/// and read/delete/overwrite arbitrary files. This rejects path separators,
/// parent-directory references, leading dots, drive/ADS markers, and control
/// characters. Legitimate ids — UUIDs, driver ids (`mysql`), theme ids
/// (`tabularis-dark`), dotted ids (`com.acme.driver`) — all pass.
pub fn validate_id_segment(id: &str) -> Result<(), String> {
    if id.is_empty() {
        return Err("Invalid identifier: must not be empty".to_string());
    }
    if id.len() > 200 {
        return Err("Invalid identifier: too long".to_string());
    }
    if id == "." || id == ".." || id.contains("..") {
        return Err(format!("Invalid identifier '{id}': parent-directory reference"));
    }
    if id.starts_with('.') {
        return Err(format!("Invalid identifier '{id}': must not start with '.'"));
    }
    if id.contains('/') || id.contains('\\') {
        return Err(format!("Invalid identifier '{id}': path separators are not allowed"));
    }
    if id.contains(':') {
        return Err(format!("Invalid identifier '{id}': ':' is not allowed"));
    }
    if id.chars().any(|c| c.is_control()) {
        return Err(format!("Invalid identifier '{id}': control characters are not allowed"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::validate_id_segment;

    #[test]
    fn accepts_legitimate_ids() {
        for id in [
            "mysql",
            "postgres",
            "tabularis-dark",
            "550e8400-e29b-41d4-a716-446655440000",
            "com.acme.driver",
            "my_theme_2",
        ] {
            assert!(validate_id_segment(id).is_ok(), "should accept {id}");
        }
    }

    #[test]
    fn rejects_traversal_and_special() {
        for id in [
            "",
            ".",
            "..",
            "../config",
            "..\\config",
            "a/../b",
            "/etc/passwd",
            "C:\\Windows",
            ".ssh",
            "name\u{0}",
        ] {
            assert!(validate_id_segment(id).is_err(), "should reject {id:?}");
        }
    }
}

pub fn get_app_config_dir() -> PathBuf {
    if let Some(proj_dirs) = ProjectDirs::from("", "", "tabularis") {

        #[cfg(target_os = "windows")]
        {
            proj_dirs.config_dir().parent().unwrap().to_path_buf()
        }
        #[cfg(not(target_os = "windows"))]
        {
            proj_dirs.config_dir().to_path_buf()
        }
    } else {
        // Fallback for weird environments
        PathBuf::from(".config/tabularis")
    }
}
