use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use reqwest::Method;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde::{Deserialize, Serialize};

use crate::{
    api::{Api, ApiError, Subscription},
    local::Local,
};

#[cfg(test)]
mod tests;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(crate) struct Profile {
    pub(crate) id: String,
    pub(crate) address: String,
    pub(crate) user_id: String,
    pub(crate) username: String,
    pub(crate) last_import: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Link {
    profile_id: String,
    remote_id: String,
    local_id: String,
    feed_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub(crate) enum IntentStatus {
    Ready,
    Unknown,
    Confirmed,
    Canceled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub(crate) struct Intent {
    pub(crate) id: String,
    pub(crate) profile_id: String,
    pub(crate) local_id: String,
    pub(crate) url: String,
    pub(crate) status: IntentStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(crate) struct Journal {
    schema_version: u32,
    pub(crate) profiles: Vec<Profile>,
    pub(crate) intents: Vec<Intent>,
    links: Vec<Link>,
    #[serde(default)]
    pending_imports: HashSet<(String, String)>,
    suppressions: HashSet<(String, String)>,
}

impl Default for Journal {
    fn default() -> Self {
        Self {
            schema_version: 1,
            profiles: Vec::new(),
            intents: Vec::new(),
            links: Vec::new(),
            pending_imports: HashSet::new(),
            suppressions: HashSet::new(),
        }
    }
}

impl Journal {
    pub(crate) fn load(local: &Local) -> Result<Self, ApiError> {
        local.block_on(async {
            local.database.execute_unprepared("CREATE TABLE IF NOT EXISTS desktop_sync_state (id INTEGER PRIMARY KEY CHECK(id = 1), document TEXT NOT NULL)")
                .await.map_err(|_| ApiError::LocalData)?;
            let row = local.database.query_one(Statement::from_string(DbBackend::Sqlite, "SELECT document FROM desktop_sync_state WHERE id = 1"))
                .await.map_err(|_| ApiError::LocalData)?;
            match row {
                Some(row) => {
                    let document: String = row.try_get("", "document").map_err(|_| ApiError::LocalData)?;
                    if document.len() > 8 * 1024 * 1024 { return Err(ApiError::LocalData); }
                    let journal: Self = serde_json::from_str(&document).map_err(|_| ApiError::LocalData)?;
                    if journal.schema_version != 1 || journal.profiles.len() > 32 || journal.intents.len() > 20_000 || journal.pending_imports.len() > 20_000 {
                        return Err(ApiError::LocalData);
                    }
                    Ok(journal)
                }
                None => Ok(Self::default()),
            }
        })
    }

    fn save(&self, local: &Local) -> Result<(), ApiError> {
        let document = serde_json::to_string(self).map_err(|_| ApiError::LocalData)?;
        if document.len() > 8 * 1024 * 1024 || self.pending_imports.len() > 20_000 {
            return Err(ApiError::LocalData);
        }
        local.block_on(local.database.execute(Statement::from_sql_and_values(DbBackend::Sqlite,
            "INSERT INTO desktop_sync_state(id, document) VALUES(1, ?) ON CONFLICT(id) DO UPDATE SET document = excluded.document", [document.into()])))
            .map_err(|_| ApiError::LocalData)?;
        Ok(())
    }
}

fn local_core(api: &Api) -> Result<Arc<Local>, ApiError> {
    api.local_core().ok_or(ApiError::LocalData)
}

fn feed_hash(url: &str) -> Result<String, ApiError> {
    raindrop::feeds::FeedUrlPolicy::new(false)
        .normalize(url)
        .map(|normalized| normalized.url_hash().to_owned())
        .map_err(|_| ApiError::Response)
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

pub(crate) fn profiles(api: &Api) -> Result<Journal, ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    Journal::load(&local)
}

pub(crate) fn connect(api: &Api, remote: &Api, username: String) -> Result<Profile, ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    let address = remote.address();
    if let Some(profile) = journal
        .profiles
        .iter()
        .find(|profile| profile.address == address && profile.user_id == remote.user_id)
    {
        return Ok(profile.clone());
    }
    if journal.profiles.len() >= 32 {
        return Err(ApiError::Conflict);
    }
    let profile = Profile {
        id: uuid::Uuid::new_v4().to_string(),
        address,
        user_id: remote.user_id.clone(),
        username,
        last_import: None,
    };
    journal.profiles.push(profile.clone());
    journal.save(&local)?;
    Ok(profile)
}

#[derive(Debug, Clone, Default, Serialize)]
pub(crate) struct ImportReport {
    pub(crate) added: usize,
    pub(crate) linked: usize,
    pub(crate) changed: usize,
    pub(crate) suppressed: usize,
}

pub(crate) fn import(api: &Api, remote: &Api, profile_id: &str) -> Result<ImportReport, ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    let profile = journal
        .profiles
        .iter()
        .find(|profile| profile.id == profile_id)
        .cloned()
        .ok_or(ApiError::Response)?;
    verify_identity(&profile, remote)?;
    let subscriptions = remote.subscriptions()?;
    let mut ids = HashSet::new();
    let mut hashes = HashSet::new();
    for subscription in &subscriptions {
        let hash = feed_hash(&subscription.feed_url)?;
        if !hashes.insert(hash)
            || !ids.insert(subscription.subscription_id.clone())
            || subscription.subscription_id.is_empty()
            || subscription.subscription_id.len() > 256
        {
            return Err(ApiError::Response);
        }
    }
    let existing = api.subscriptions()?;
    let existing_ids: HashSet<_> = existing
        .iter()
        .map(|subscription| subscription.subscription_id.as_str())
        .collect();
    let mut report = ImportReport::default();
    let links: HashMap<_, _> = journal
        .links
        .iter()
        .filter(|l| l.profile_id == profile_id)
        .map(|l| (l.remote_id.as_str(), l))
        .collect();
    let mut pending = Vec::new();
    for remote_subscription in subscriptions {
        let hash = feed_hash(&remote_subscription.feed_url)?;
        if journal
            .suppressions
            .contains(&(profile_id.to_owned(), hash.clone()))
        {
            report.suppressed += 1;
            continue;
        }
        if let Some(link) = links.get(remote_subscription.subscription_id.as_str()) {
            if !existing_ids.contains(link.local_id.as_str()) {
                journal.suppressions.insert((profile_id.to_owned(), hash));
                report.suppressed += 1;
            } else if link.feed_hash != hash {
                report.changed += 1;
            }
            continue;
        }
        pending.push(remote_subscription);
    }
    if !pending.is_empty() {
        for subscription in &pending {
            journal
                .pending_imports
                .insert((profile_id.to_owned(), feed_hash(&subscription.feed_url)?));
        }
        journal.save(&local)?;
        let mut document = String::from("<opml version=\"2.0\"><body>");
        for subscription in &pending {
            document.push_str(&format!(
                "<outline type=\"rss\" xmlUrl=\"{}\"/>",
                quick_xml::escape::escape(&subscription.feed_url)
            ));
        }
        document.push_str("</body></opml>");
        report.added = local.import_opml(document.as_bytes())?;
        report.linked = pending.len().saturating_sub(report.added);
    }
    // Normalize each URL once, not once per pair of feeds. A no-op import
    // never asks SQLite for the same paginated snapshot twice.
    let mut imported = HashMap::new();
    if !pending.is_empty() {
        for sub in api.subscriptions()? {
            imported.insert(feed_hash(&sub.feed_url)?, sub.subscription_id);
        }
    }
    for remote_subscription in pending {
        let hash = feed_hash(&remote_subscription.feed_url)?;
        let local_id = imported.remove(&hash).ok_or(ApiError::LocalData)?;
        journal.links.push(Link {
            profile_id: profile_id.to_owned(),
            remote_id: remote_subscription.subscription_id.clone(),
            local_id,
            feed_hash: hash.clone(),
        });
        journal
            .pending_imports
            .remove(&(profile_id.to_owned(), hash));
    }
    let profile = journal
        .profiles
        .iter_mut()
        .find(|profile| profile.id == profile_id)
        .ok_or(ApiError::Response)?;
    profile.last_import = Some(now());
    journal.save(&local)?;
    Ok(report)
}

fn verify_identity(profile: &Profile, remote: &Api) -> Result<(), ApiError> {
    if profile.address != remote.address()
        || profile.user_id != remote.user_id
        || remote.user_id.is_empty()
    {
        return Err(ApiError::Unauthorized);
    }
    Ok(())
}

pub(crate) fn queue_push(
    api: &Api,
    profile_id: &str,
    subscription_id: &str,
) -> Result<(), ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    if !journal
        .profiles
        .iter()
        .any(|profile| profile.id == profile_id)
    {
        return Err(ApiError::Response);
    }
    let subscription = api
        .subscriptions()?
        .into_iter()
        .find(|subscription| subscription.subscription_id == subscription_id)
        .ok_or(ApiError::Response)?;
    if journal.intents.iter().any(|intent| {
        intent.profile_id == profile_id
            && intent.local_id == subscription_id
            && intent.status != IntentStatus::Canceled
    }) {
        return Err(ApiError::Conflict);
    }
    if journal.intents.len() >= 20_000 {
        return Err(ApiError::Conflict);
    }
    journal.intents.push(Intent {
        id: uuid::Uuid::new_v4().to_string(),
        profile_id: profile_id.to_owned(),
        local_id: subscription_id.to_owned(),
        url: subscription.feed_url,
        status: IntentStatus::Ready,
    });
    journal.save(&local)
}

pub(crate) fn push_pending(api: &Api, remote: &Api, profile_id: &str) -> Result<(), ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    let profile = journal
        .profiles
        .iter()
        .find(|profile| profile.id == profile_id)
        .ok_or(ApiError::Response)?;
    verify_identity(profile, remote)?;
    let mut upstream = HashMap::new();
    for subscription in remote.subscriptions()? {
        upstream.insert(feed_hash(&subscription.feed_url)?, subscription);
    }
    // unsubscribe and account changes share the journal lock. Read one
    // bounded snapshot instead of enumerating the library for every POST.
    let mut local_urls = HashMap::new();
    for sub in api.subscriptions()? {
        local_urls.insert(sub.subscription_id, feed_hash(&sub.feed_url)?);
    }
    for index in 0..journal.intents.len() {
        let intent = journal.intents[index].clone();
        if intent.profile_id != profile_id
            || matches!(
                intent.status,
                IntentStatus::Confirmed | IntentStatus::Canceled
            )
        {
            continue;
        }
        if intent.status == IntentStatus::Unknown {
            let hash = feed_hash(&intent.url)?;
            if let Some(subscription) = upstream.get(&hash) {
                acknowledge(&mut journal, index, subscription.clone(), &local)?;
            }
            continue;
        }
        if local_urls.get(&intent.local_id) != Some(&feed_hash(&intent.url)?) {
            journal.intents[index].status = IntentStatus::Canceled;
            journal.save(&local)?;
            continue;
        }
        journal.intents[index].status = IntentStatus::Unknown;
        journal.save(&local)?;
        match remote.ensure_subscription(&intent.url) {
            Ok(created) => acknowledge(&mut journal, index, created.subscription, &local)?,
            Err(error) => {
                if matches!(
                    error,
                    ApiError::Unauthorized | ApiError::Forbidden | ApiError::RateLimited
                ) {
                    journal.intents[index].status = IntentStatus::Ready;
                    journal.save(&local)?;
                }
                return Err(error);
            }
        }
    }
    Ok(())
}

fn acknowledge(
    journal: &mut Journal,
    index: usize,
    remote: Subscription,
    local: &Local,
) -> Result<(), ApiError> {
    let intent = &mut journal.intents[index];
    let profile_id = intent.profile_id.clone();
    let local_id = intent.local_id.clone();
    let hash = feed_hash(&intent.url)?;
    if feed_hash(&remote.feed_url)? != hash {
        return Err(ApiError::Response);
    }
    intent.status = IntentStatus::Confirmed;
    if !journal
        .links
        .iter()
        .any(|link| link.profile_id == profile_id && link.remote_id == remote.subscription_id)
    {
        journal.links.push(Link {
            profile_id,
            remote_id: remote.subscription_id.clone(),
            local_id,
            feed_hash: hash,
        });
    }
    journal.save(local)
}

pub(crate) fn cancel_intent(api: &Api, profile_id: &str, id: &str) -> Result<(), ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    let intent = journal
        .intents
        .iter_mut()
        .find(|intent| {
            intent.id == id
                && intent.profile_id == profile_id
                && matches!(intent.status, IntentStatus::Ready | IntentStatus::Unknown)
        })
        .ok_or(ApiError::Response)?;
    intent.status = IntentStatus::Canceled;
    journal.save(&local)
}

pub(crate) fn unsubscribe(api: &Api, subscription_id: &str) -> Result<(), ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    if let Some(subscription) = api
        .subscriptions()?
        .iter()
        .find(|subscription| subscription.subscription_id == subscription_id)
    {
        let hash = feed_hash(&subscription.feed_url)?;
        for source in journal
            .pending_imports
            .iter()
            .filter(|(_, pending_hash)| pending_hash == &hash)
        {
            journal.suppressions.insert(source.clone());
        }
        journal
            .pending_imports
            .retain(|(_, pending_hash)| pending_hash != &hash);
    }
    for link in journal
        .links
        .iter()
        .filter(|link| link.local_id == subscription_id)
    {
        journal
            .suppressions
            .insert((link.profile_id.clone(), link.feed_hash.clone()));
    }
    for intent in journal
        .intents
        .iter()
        .filter(|intent| intent.local_id == subscription_id)
    {
        journal
            .suppressions
            .insert((intent.profile_id.clone(), feed_hash(&intent.url)?));
    }
    for intent in journal
        .intents
        .iter_mut()
        .filter(|intent| intent.local_id == subscription_id && intent.status == IntentStatus::Ready)
    {
        intent.status = IntentStatus::Canceled;
    }
    journal.save(&local)?;
    api.write::<serde_json::Value>(
        Method::DELETE,
        &format!("api/v1/subscriptions/{subscription_id}"),
        &serde_json::Value::Null,
    )?;
    Ok(())
}

pub(crate) fn disconnect(api: &Api, profile_id: &str) -> Result<(), ApiError> {
    let local = local_core(api)?;
    let _guard = local.sync_lock.lock().map_err(|_| ApiError::LocalData)?;
    let mut journal = Journal::load(&local)?;
    journal.profiles.retain(|profile| profile.id != profile_id);
    journal
        .intents
        .retain(|intent| intent.profile_id != profile_id);
    journal.links.retain(|link| link.profile_id != profile_id);
    journal
        .pending_imports
        .retain(|(profile, _)| profile != profile_id);
    journal
        .suppressions
        .retain(|(profile, _)| profile != profile_id);
    journal.save(&local)
}
