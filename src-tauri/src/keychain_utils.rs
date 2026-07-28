use keyring::Entry;

const SERVICE_NAME: &str = "tabularis";

// Diagnostics go through the `log` crate, never raw println!/eprintln!:
//  - This binary also runs as the `--mcp` subprocess whose stdout carries the
//    JSON-RPC stream; stray prints corrupt that protocol.
//  - These lines reference connection ids / names and OS keychain error text,
//    which are credential-adjacent metadata that must not leak to stdout in
//    release builds. `log::debug!` is filtered out by default in production.

pub fn set_db_password(connection_id: &str, password: &str) -> Result<(), String> {
    log::debug!("[Keychain] Setting DB password for {}", connection_id);
    let entry =
        Entry::new(SERVICE_NAME, &format!("{}:db", connection_id)).map_err(|e| e.to_string())?;
    entry.set_password(password).map_err(|e| {
        log::warn!("[Keychain] Error setting password: {}", e);
        e.to_string()
    })
}

pub fn get_db_password(connection_id: &str, connection_name: &str) -> Result<String, String> {
    if connection_name.is_empty() {
        log::debug!("[Keychain] Getting DB password for {}", connection_id);
    } else {
        log::debug!(
            "[Keychain] Getting DB password for {} ({})",
            connection_name,
            connection_id
        );
    }
    let entry =
        Entry::new(SERVICE_NAME, &format!("{}:db", connection_id)).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(pwd) => {
            log::debug!("[Keychain] Password found for {}", connection_id);
            Ok(pwd)
        }
        Err(e) => {
            log::warn!("[Keychain] Error getting password for {}: {}", connection_id, e);
            Err(e.to_string())
        }
    }
}

pub fn delete_db_password(connection_id: &str) -> Result<(), String> {
    let entry =
        Entry::new(SERVICE_NAME, &format!("{}:db", connection_id)).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(_) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

pub fn set_ssh_password(connection_id: &str, password: &str) -> Result<(), String> {
    log::debug!("[Keychain] Setting SSH password for {}", connection_id);
    let entry =
        Entry::new(SERVICE_NAME, &format!("{}:ssh", connection_id)).map_err(|e| e.to_string())?;
    entry.set_password(password).map_err(|e| {
        log::warn!("[Keychain] Error setting SSH password: {}", e);
        e.to_string()
    })
}

pub fn get_ssh_password(connection_id: &str, connection_name: &str) -> Result<String, String> {
    if connection_name.is_empty() {
        log::debug!("[Keychain] Getting SSH password for {}", connection_id);
    } else {
        log::debug!(
            "[Keychain] Getting SSH password for {} ({})",
            connection_name,
            connection_id
        );
    }
    let entry =
        Entry::new(SERVICE_NAME, &format!("{}:ssh", connection_id)).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(pwd) => {
            log::debug!("[Keychain] SSH Password found for {}", connection_id);
            Ok(pwd)
        }
        Err(e) => {
            log::warn!(
                "[Keychain] Error getting SSH password for {}: {}",
                connection_id,
                e
            );
            Err(e.to_string())
        }
    }
}

pub fn delete_ssh_password(connection_id: &str) -> Result<(), String> {
    let entry =
        Entry::new(SERVICE_NAME, &format!("{}:ssh", connection_id)).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(_) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

pub fn set_ssh_key_passphrase(connection_id: &str, passphrase: &str) -> Result<(), String> {
    log::debug!("[Keychain] Setting SSH key passphrase for {}", connection_id);
    let entry = Entry::new(SERVICE_NAME, &format!("{}:ssh_passphrase", connection_id))
        .map_err(|e| e.to_string())?;
    entry.set_password(passphrase).map_err(|e| {
        log::warn!("[Keychain] Error setting SSH key passphrase: {}", e);
        e.to_string()
    })
}

pub fn get_ssh_key_passphrase(
    connection_id: &str,
    connection_name: &str,
) -> Result<String, String> {
    if connection_name.is_empty() {
        log::debug!("[Keychain] Getting SSH key passphrase for {}", connection_id);
    } else {
        log::debug!(
            "[Keychain] Getting SSH key passphrase for {} ({})",
            connection_name,
            connection_id
        );
    }
    let entry = Entry::new(SERVICE_NAME, &format!("{}:ssh_passphrase", connection_id))
        .map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(pwd) => {
            log::debug!("[Keychain] SSH key passphrase found for {}", connection_id);
            Ok(pwd)
        }
        Err(e) => {
            log::warn!(
                "[Keychain] Error getting SSH key passphrase for {}: {}",
                connection_id,
                e
            );
            Err(e.to_string())
        }
    }
}

pub fn delete_ssh_key_passphrase(connection_id: &str) -> Result<(), String> {
    let entry = Entry::new(SERVICE_NAME, &format!("{}:ssh_passphrase", connection_id))
        .map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(_) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

pub fn set_ai_key(provider: &str, key: &str) -> Result<(), String> {
    log::debug!("[Keychain] Setting AI key for {}", provider);
    let entry =
        Entry::new(SERVICE_NAME, &format!("ai_key:{}", provider)).map_err(|e| e.to_string())?;
    entry.set_password(key).map_err(|e| {
        log::warn!("[Keychain] Error setting AI key: {}", e);
        e.to_string()
    })
}

pub fn get_ai_key(provider: &str) -> Result<String, String> {
    log::debug!("[Keychain] Getting AI key for {}", provider);
    let entry =
        Entry::new(SERVICE_NAME, &format!("ai_key:{}", provider)).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(pwd) => Ok(pwd),
        Err(keyring::Error::NoEntry) => Err("No key found".to_string()),
        Err(e) => {
            log::warn!("[Keychain] Error getting AI key for {}: {}", provider, e);
            Err(e.to_string())
        }
    }
}

pub fn delete_ai_key(provider: &str) -> Result<(), String> {
    let entry =
        Entry::new(SERVICE_NAME, &format!("ai_key:{}", provider)).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(_) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
