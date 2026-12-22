# Home Assistant access

Start in Groly under **Settings → Integrations → Home Assistant**. You need Home Assistant 2026.11 or later, administrator access and [HACS](https://www.hacs.xyz/docs/use/). Home Assistant must be able to reach your Groly server.

## Connect Groly

1. **Choose lists.** Select the shopping lists to share and tap **Next**. Groly creates one key for the selection. Use **Back** to change the selection without generating another key. Keep Groly open.
2. **Install via HACS.** Tap **Install via HACS** in Groly. If My Home Assistant asks for an address, enter your Home Assistant address. Confirm adding the repository if prompted, download the latest stable version of Groly in HACS and restart Home Assistant. The [HACS link](https://my.home-assistant.io/redirect/hacs_repository/?owner=peterthepeter&repository=groly-home-assistant&category=integration) contains only public repository details.
3. **Connect your lists.** In Home Assistant, go to **Settings → Devices & services → Add integration → Groly**. Copy the Groly server address and key into separate fields. Wait for confirmation in Groly, then select **Done**. Look for your lists under **To-do lists** in Home Assistant.

**If the link doesn’t open HACS**, expand **Link not working? Add the repository in HACS** in Groly. Copy the GitHub link into **HACS → ⋮ → Custom repositories**, choose **Integration** and select **Add**. Download Groly in HACS and restart Home Assistant before continuing with step 3.

![Selecting an owned test list on a phone](screenshots/HomeAssistant.png)

## Control access

Open **Settings → Integrations → Home Assistant**. Each account has at most one active Home Assistant key. Select shopping lists you own. A connection can read and modify all items in those lists, including marking items complete, reopening and deleting them. Members retain their normal Groly permissions. Checklists are excluded. Create shopping lists in Groly. Select at least one to issue a key. You can later turn off every list without invalidating the key.

Keep Groly open until you have entered both values in Home Assistant. Copy the server origin and key separately. Use an HTTPS address reachable from the Home Assistant host. The address must point to Groly directly. Never put a key in a URL, a screenshot, a diagnostic export or a log. Treat clipboard history, Home Assistant configuration and backups as sensitive. HTTP exposes the entire exchange in plain text.

Paste the key into the Groly integration in Home Assistant during setup. Groly waits for Home Assistant to confirm the connection. Closing the guide before confirmation keeps your list selection. Reopen it to continue with the same key. Replace the key only if you no longer have it. After confirmation, opening Home Assistant in Groly takes you directly to list access. Under **Connection**, check the last confirmed contact or choose **Installation guide**. Home Assistant normally confirms the connection every 10 minutes. Groly warns you after 25 minutes without a confirmation. List events still trigger sync immediately. A delayed confirmation does not reset setup.

To add an existing shopping list later, reopen **Settings → Integrations → Home Assistant** in Groly, enable the additional list and select **Save**. Turn off a list and save to remove access without deleting it. Neither change restarts setup. The same key continues to work. Home Assistant cannot access new lists created in Groly until you enable them.

Selecting **Done**, closing the screen or reloading Groly clears the displayed key. It cannot be read again. Use **Connection** to copy the server address, reopen the guide, replace the key or revoke access. After replacement, update the key in the client. If a response was lost, reopen the settings and replace the key if needed. Revocation stops future access. It cannot remove data already copied elsewhere. After restoring a server backup, review grants and rotate keys that may have been restored.

## Data flow

Home Assistant requests data from Groly. Pairing with Alexa is optional. Only Alexa Devices should handle Amazon credentials. Send only the item title and optional detail as combined text to the selected Amazon list. Use a separate named Amazon list for each additional voice target. Review potential duplicates before merging open items. Use disposable lists during testing. If Alexa omits a linked open item, Groly keeps it and waits for the original entry to return. Repeated omissions do not trigger a new Amazon entry. Only confirm recovery of a completely empty list after checking it directly in Alexa. Check the pairing with a uniquely named test item and verify completion from Groly. If a list is missing, verify ownership, connection access, the Amazon account and Alexa Devices availability.

## Client API v1

Send `Authorization: Bearer <key>` on every request. Do not send cookies or follow redirects. Validate TLS certificates. Only use the configured origin. Protect authorization headers and response bodies from proxy and application logging. No browser session, user ID or Amazon credential is needed. The browser-only connection manager is outside the client API.

### GET /api/ha/v1

One complete snapshot covers the connection. Example with illustrative IDs and versions:

```json
{
  "apiVersion": 1,
  "connectionId": "connectionA",
  "revision": 3,
  "complete": true,
  "lists": [{"id":"listA","name":"Family","grantRevision":1}],
  "items": [
    {"id":"itemA","listId":"listA","name":"Milk","quantityInfo":"2 L","isChecked":false,"version":100}
  ],
  "deleted": [{"listId":"listA","itemId":"itemB","version":98}]
}
```

Persist identity by server, connection ID, list ID and item ID. Titles can change. IDs are opaque strings. Order has no meaning. Treat revision and version as opaque integers. Revision covers connection settings and grants. Each list carries the revision of its most recent grant as `grantRevision`. Keep the native entity identity across grants. Discard its Alexa pairing and queued operations when this value changes, even if the client missed the intervening removal. Version covers an individual item. Checked items remain visible until removed or cleaned up. A deletion record contains the last item version at explicit deletion. Match only a known pair and recheck conflicts before acting. Automatic cleanup and moves do not confirm deletion. Never infer deletion from absence. Stop writes for missing, inconsistent, incomplete or ambiguous data. Reconcile only the newly added pair during a later initial merge.

### POST /api/ha/v1/status

The separate Home Assistant client must implement this exchange. Send a JSON object with the identity and revision from a validated, complete snapshot. Use the same bearer key and `Content-Type: application/json`.

```json
{"connectionId":"connectionA","revision":3}
```

A successful response has HTTP status 200. The server supplies the Unix timestamp in seconds.

```json
{"apiVersion":1,"connectionId":"connectionA","revision":3,"lastConfirmedAt":1797840000}
```

The first acknowledgment completes setup in Groly. Repeating it updates only the last confirmed contact. Reading a snapshot, opening an event stream or generating a key cannot complete setup. Changing grants keeps the confirmation. Replacing the key clears it. Revocation removes the connection.

#### Home Assistant client requirements

1. Test the configured origin and key by fetching a snapshot. Validate the API version, identity, revision and complete payload. An empty list selection is valid. Send the acknowledgment only when the integration is ready to use the connection. A canceled preview must leave setup pending.
2. Check the acknowledgment response against the snapshot before showing success. Show the connection state and last successful contact in Home Assistant during setup and in the integration settings. Offer a manual retest. Never display the stored key.
3. While running, send a status request every 10 minutes and mark the connection stale after 25 minutes without confirmation. Keep retries for pending work independent of this timer. After reconnecting, validate a fresh snapshot first. On 409 refresh the snapshot and verify identity before retrying. Never silently switch connections. Respect rate limits and backoff. Stop confirmations when the integration is unloaded.
4. Distinguish invalid credentials, network or TLS failure, incompatible data and throttling in the setup UI. Keep the last successful timestamp during outages and show the error locally. Groly cannot observe failures that never reach it. After 25 minutes without confirmation, mark contact stale. Restore the active state on the next success. Track Alexa and list synchronization errors separately.
5. Test cancellation, timeout, invalid key, credential replacement, grant changes, a dropped acknowledgment response, restart, recovery after missed confirmations and revocation against a disposable Groly database. Verify both interfaces and check that diagnostics omit secrets.

### POST /api/ha/v1

Send a single flat JSON object per operation with Content-Type application/json, at most 16 KiB. Generate a fresh requestId for each intent, 16–128 ASCII letters, digits, underscores or hyphens. UUIDs work. Include the current connection revision. These independent examples assume the snapshot above.

```jsonl
{"action":"add","requestId":"example-request-01","revision":3,"listId":"listA","name":"Eggs","quantityInfo":"6"}
{"action":"update","requestId":"example-request-02","revision":3,"listId":"listA","itemId":"itemA","version":100,"name":"Oat milk","quantityInfo":null}
{"action":"update","requestId":"example-request-03","revision":3,"listId":"listA","itemId":"itemA","version":100,"isChecked":true}
{"action":"delete","requestId":"example-request-04","revision":3,"listId":"listA","itemId":"itemA","version":100,"confirmed":true}
```

- Names and non-null details must be nonblank strings without control characters, up to 512 UTF-16 code units. Outer whitespace is trimmed. Send null to clear a detail. Unknown fields are rejected.
- Add returns the matching open item if its title and detail match exactly within that list. Matching is case-sensitive. Empty and absent detail are equivalent. Multiple matches are ambiguous. A checked item does not prevent a new purchase.
- Update accepts any nonempty subset of name, quantityInfo and isChecked. Use false to reopen. A collision with another open item returns a conflict. Groly rejects stale versions. A queued Groly update can supersede intervening HA edits if no other Groly write intervened.
- Delete requires positive confirmation and the exact item version. Never send it in response to an empty list or a failed fetch.
- HTTP 200 returns e.g. `{"id":"itemC","replay":false}`. Persist the exact request before sending. On a lost response retry the identical request with the same ID. A successful replay returns the original ID and replay true, even after cleanup. This acknowledges an earlier operation and does not guarantee that the object still exists. Refetch for current data. Receipts survive key rotation and are removed on revocation. Never replay a queue against another connection.

| HTTP | error | Client action |
| --- | --- | --- |
| 400 | invalid | Check fields, IDs, JSON size and confirmation. |
| 401 | unauthorized | Stop, check the key and account, and reauthenticate. |
| 403 | forbidden | Stop pending operations. Review ownership and selected lists. |
| 404 | missing | Refetch. Do not recreate the missing item automatically. |
| 409 | conflict | Refetch and prefer Groly. Check revision, version, duplicate matches and request ID reuse. |
| 429 | rate_limit | Back off through the next minute. Limit concurrent streams. |
| 5xx or transport failure | May have no JSON | Reconnect with backoff and resolve outstanding receipts before new writes. |

Application errors contain an error field. Treat proxy errors and malformed responses as uncertain. The server allows 180 authenticated requests per minute per connection and up to three streams. Invalid attempts are limited by client address.

### GET /api/ha/v1/events

Authenticated server-sent events carry invalidations only. Expect `data: {"type":"refresh"}` on opening and `data: {"type":"changed","listId":"listA"}` for scoped changes. Comment heartbeats run every 15 seconds. Fetch a fresh snapshot after opening, reconnecting or receiving changes. Coalesce bursts. Events have no replay cursor and may include your own writes. Do not write back solely because an event arrived. Access changes and key rotation can close streams. Stop using old grants and revalidate before resuming. Periodically reconcile to cover missed events and cleanup.
