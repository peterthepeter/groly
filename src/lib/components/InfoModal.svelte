<script lang="ts">
	import { onMount } from 'svelte';
	import { slide } from 'svelte/transition';
	import { currentLang, t } from '#lib/i18n.svelte';

	let { onClose }: { onClose: () => void } = $props();

	const lang = $derived(currentLang());

	type InfoItem = { title: string; text: string; link?: { href: string; label: string } };
	type InfoSection = { section: string; svg: string; items: InfoItem[] };

	const sections = $derived<InfoSection[]>(lang === 'en' ? [
		{
			section: 'App & Basics',
			svg: `<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>`,
			items: [
				{ title: t.settings_help_title, text: t.settings_help_description, link: { href: '/einstellungen', label: t.nav_settings } },
				{ title: 'Home Assistant', text: t.ha_status_help + ' ' + t.ha_help, link: { href: '/einstellungen#integrations-title', label: t.ha_integrations } },
				{ title: t.admin_page_title, text: t.admin_help_description },
				{ title: t.icon_settings_title, text: t.icon_help, link: { href: '/einstellungen#app-icon', label: t.icon_settings_title } },
				{
					title: 'One-handed use',
					text: 'Groly is designed for one-handed use. New items appear at the bottom and lists grow upward; navigation and sheets also open from the bottom.'
				},
				{
					title: 'Offline & sync',
					text: 'You can keep working without an internet connection. Changes are saved on your device and synced automatically when you are back online. Private offline data and pending changes stay assigned to your account when you switch accounts.'
				},
				{
					title: 'Account security',
					text: 'Changing your password signs out your other devices and invalidates old reset links. A password reset signs out all existing sessions. Signing out stops push notifications for that account on this device; they resume after you sign in again.'
				},
				{
					title: 'Language',
					text: 'Sign-in and invite pages appear in German for German browsers and English otherwise. After signing in, you can choose either language in Settings; your choice is saved for your account.'
				},
				{
					title: 'Date and time formats',
					text: 'Choose both formats in Settings → General. Groly uses your browser’s region to fill in the first formats and saves them for your account. The same settings apply across the app and on your other devices.'
				},
				{
					title: 'Updates',
					text: 'When an update is ready, an arrow appears in the top bar. Tap it and reload Groly from the dialog.'
				},
				{
					title: 'Backups before upgrades',
					text: 'Before a new server version first starts, Groly saves a verified copy of the database and uploaded images in backups beside the database. Keep enough free space for both. If the backup fails, startup stops; the operator can check the container logs. Backups are never automatically deleted. To restore, stop Groly and restore the database and uploads from the same backup, then start the matching previous image. See the operator upgrade guide for the complete procedure.'
				},
				{
					title: 'Quick access',
					text: t.shortcut_help_details,
					link: { href: '/einstellungen/schnellzugriff', label: 'Set up shortcuts' }
				},
				{
					title: 'Keep screen on',
					text: 'Groly can keep the screen awake while you shop, cook from a recipe, or meditate. Each context can be enabled separately in Settings.',
					link: { href: '/einstellungen', label: 'Manage in Settings' }
				}
			]
		},
		{
			section: 'Lists',
			svg: `<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>`,
			items: [
				{ title: t.sort_mode_title, text: t.lists_sort_help },
				{
					title: 'Open, edit & sort',
					text: 'Tap a list to open it. Long-press a list you own to edit its name, additional info, icon, item sorting, and location. Done returns to the editor. Save applies your edits and Cancel discards them.'
				},
				{
					title: 'Checklists',
					text: 'Tap + in Lists, then choose Checklist under List type. Long-press the list in the overview to duplicate it or reopen every entry. Add multiple entries from the same bottom bar. Changing the section keeps the keyboard open while you type. Add an optional note when creating or editing an entry. The checklist shows a one-line preview, and the dots open the full note, including for people with view access. Notes are copied when you duplicate the list. Completed entries stay in place. Use + and New section to create a section with its first entry. Choose Set as default to use it next time. For an existing section, choose it and reopen the section picker to set it as the default. Without a default, Groly starts with the section you last used to add an entry to that checklist on this device. The header shows how many entries are complete. Tap the progress count to show all entries or only open ones. Open Manage and choose Sections to add, rename, reorder or remove sections and set the default. Sort shows drag handles and retains completion marks. Delete entries starts with an empty selection. Tap any entries or use Select checked entries, then confirm the number to delete. Uncheck all entries reopens completed entries. Done returns to Manage. After deleting a selection or unchecking all entries, you can choose another action. Tap Close or outside the menu to return to the checklist. Swipe left on an entry and tap Delete to remove it. Undo is available briefly. Tap the dots beside an entry to move it, set a personal reminder or save it with the star. Tap the star in the bottom bar and choose Add favourite to save a new favourite directly. Saved entries can be added to any checklist. A reminder needs to sync with the server before it can send a push.'
				},
				{
					title: 'Share & notify',
					text: 'Long-press a list and open Sharing & members to invite users or manage access. Your unsaved list edits remain available when you return. Invitations and member changes take effect in the sharing dialog. Change notifications for a shared list in the editor and confirm with Save.'
				},
				{
					title: 'Location detection',
					text: 'Assign a location while editing a list and Groly can open it automatically when you open the app or return from the background within 100 m. Tapping a push reminder opens its destination instead, such as the matching tracker. Your GPS location stays on your device; only address searches are sent to OpenStreetMap.',
					link: { href: '/einstellungen?expand=location', label: 'Enable location detection' }
				},
				{
					title: 'Location access on iPhone',
					text: 'If your installed Groly app repeatedly asks for location access, open the same Groly address in Safari. In Page Menu → Website Settings, set Location to Allow. Also check iPhone Settings → Privacy & Security → Location Services → Safari Websites (or Groly, if listed): choose While Using the App. If prompts continue, reinstalling the home screen app after granting access may help. Before removing it, go online and wait until all pending changes have synced; unsynced changes can be lost. Then remove the home screen app and add it again from the same Safari address. Permission behavior can vary with the iOS version.'
				},
				{
					title: 'List view',
					text: 'Prefer compact rows to tiles? Switch to List view in Settings. Items share one card with fine dividers, category icons on the left, and quantities on the right. Long names wrap. Tap a row to check it off; long-press to edit. Completed items stay in a separate collapsible group above.',
					link: { href: '/einstellungen', label: 'Choose a list view' }
				}
			]
		},
		{
			section: 'Items',
			svg: `<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><polyline points="3 6 4 7 6 5"/><polyline points="3 12 4 13 6 11"/><polyline points="3 18 4 19 6 17"/>`,
			items: [
				{
					title: 'Add items',
					text: 'Separate several items with commas, for example “2x Milk, 500g Ground beef, Bread”. Quantities at the start are recognized automatically. With an empty input, frequently used items that are not on your list appear above it. Typing filters your history. Tap a suggestion to add it with the entered quantity; a brief checkmark confirms it. Search results already on your list have a small checkmark and cannot be added again from suggestions.'
				},
				{
					title: 'Use & edit',
					text: 'Tap an item to check it off. Long-press to edit or delete it. In Edit item, choose a different shopping list on the top row and tap Save to move the item. You can move it to lists you can edit, including lists already loaded on this device when offline. Swipe a long name sideways to reveal it in full.'
				},
				{
					title: 'Categories',
					text: 'Groly automatically recognizes items and shows a matching category or product icon. Long-press an item to change its category or return to Automatic. Groly remembers your choice for items with the same name. In Settings → Shopping lists → Sort items, choose a sort order for open items: by category, A–Z, Z–A, or off. If you sort by category, drag the categories or tap a handle to change their order. In a list you own, turn off Use global settings in the list editor to choose a different sort order for that list.',
					link: { href: '/einstellungen/kategorien', label: 'Set item sorting' }
				},
				{
					title: 'Favorites',
					text: 'Long-press an item and tap the star beside its quantity to save it. Open + → Favorites to add saved items quickly; long-press a favorite to edit its name, quantity, and category. Save or cancel your changes; Remove opens a separate confirmation. Editing a favorite does not change existing shopping items. Favorites follow your shopping list layout: tiles or compact rows with fine dividers. A green dot marks items already on the list; a brief checkmark confirms adding an item. Once loaded on this device, favorites also work offline. Additions, edits, and removals sync when you reconnect.'
				}
			]
		},
		{
			section: 'Trackers',
			svg: `<path d="M3 3v18h18"/><path d="m7 15 3-3 3 2 4-5"/>`,
			items: [
				{
					title: 'Today & history',
					text: 'The shared tracker header combines Today, History, and—when enabled—Nutrition. The active tab uses your theme accent; Nutrition uses orange. The menu stays available in all three views; use the arrows below the header to change the date in History and Nutrition. Use + to open Quick Log. Tap a tracker card to expand it and manage its entries. History summarizes your data by day, week, or month in one shared card. Neutral section headings and fine dividers organize the history; tracker colors identify the charts. Existing expand/collapse controls remain available, and sections without relevant data are hidden.'
				},
				{
					title: 'PDF export',
					text: 'Use PDF export in History to select a period and report sections. Loading report data requires a server connection. If export fails, your selection stays in the dialog so you can reconnect and try again.'
				},
				{
					title: 'Supplements & reminders',
					text: 'Create supplements under Manage with a name, unit, and optional nutrients. If you sort by frequency in Quick Log, supplement tiles keep their positions while you log. The order updates the next time you open Quick Log. Use the bell to schedule reminders; logging a supplement up to 45 minutes early completes its closest reminder. Tap today’s reminder status in the header to expand compact intake rows. The complete current week opens scrolled to today. All days scroll freely while the reminder-status row stays visible. Taken supplements are crossed out on their actual date; tap a time group today to change its reminder status. The same week plan is also available under Manage.',
					link: { href: '/tracker/verwalten', label: 'Open Manage' }
				},
				{
					title: 'Water',
					text: 'Enable Water under Manage, then log a preset or custom amount from its card. Set a daily goal and expand the card to review or delete entries.'
				},
				{
					title: 'Caffeine',
					text: 'Save your usual drinks and log them from the Caffeine card. Groly tracks milliliters and caffeine against your daily limit; drinks and the limit are editable under Manage.'
				},
				{
					title: 'Meditation',
					text: 'Choose a preset or custom duration and start the timer. Preparation time, sounds, daily goal, and reminder weekdays are configurable under Manage; ending early still saves the elapsed time.'
				},
				{
					title: 'Mood journal',
					text: 'Record mood and daily energy on a 1–5 scale, then optionally add feelings, activities, contexts, gratitude, or a note. The completed previous week appears as a factual review from four entries and remains available in weekly History. Its Today card can be hidden directly or disabled under Manage.'
				},
				{
					title: 'Nutrition',
					text: 'Log meals using product search, barcode scanning, or complete custom nutrition values. The daily balance shows calories and macros at a glance; individual ingredients and meal templates can be created and managed in Favorites. Daily targets can be entered manually or explicitly filled from the needs calculator. Recipes can be matched once and then logged by serving. The bottom Tracker button returns to the tracker overview.'
				}
			]
		},
		{
			section: 'Recipes',
			svg: `<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>`,
			items: [
				{
					title: 'Create or import',
					text: 'Use + to create a recipe manually or import one from any public recipe page that provides compatible structured recipe data. If a page cannot be imported, Groly shows a message. For a new recipe, choose Paste recipe text or paste ingredients and steps separately. Check the result before saving. Nutrition text goes into the description. Type one ingredient per line (e.g. 400 g flour), use the unit bar and press Enter for the next ingredient or step.'
				},
				{
					title: 'Cook & shop',
					text: 'All ingredients remain readable when cooking. Tap the shopping-bag button to select ingredients and a destination list, then confirm at the bottom. Your ingredient selection is remembered for each recipe, including after adding to a list. Unselected ingredients move below the selected ones the next time you open the dialog; rows stay in place while you change the selection. You can also create a new list in this dialog.'
				},
				{
					title: 'Meal plan',
					text: 'Plan several meals per day, adjust servings, and add one meal or the entire week to a shopping list. New plans use your local calendar day. Older entries affected by the date bug may appear one day earlier after upgrading to 1.0; move those entries to the intended day.'
				},
				{
					title: 'Organize & remember',
					text: 'The shared header contains Recipes and Meal Plan. Search opens below the tabs; switching to Meal Plan closes the search and resets its filters. Recipes are grouped by category. Choose or create a category below the photo when adding or editing a recipe, in the URL import preview, or by tapping the category on the recipe photo. For an uncategorized recipe, open More and choose Change category. Add or edit tags from the same menu. Each recipe can have one category, and the overview also shows uncategorized recipes. Open Sort and choose Manage categories to add, rename, reorder, or remove categories. Recipes from a removed category move to Uncategorized. Existing favorites are grouped in the Favorites category. Use tags to filter across categories. “Cooked today” updates the cooking history; use the sort menu to change the recipe order.'
				},
				{
					title: 'Offline recipes',
					text: 'Previously opened recipes remain available offline with their ingredients and steps. Recipes not yet saved on this device show an offline message with a retry button.'
				}
			]
		}
	] : [
		{
			section: 'App & Grundlagen',
			svg: `<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>`,
			items: [
				{ title: t.settings_help_title, text: t.settings_help_description, link: { href: '/einstellungen', label: t.nav_settings } },
				{ title: 'Home Assistant', text: t.ha_status_help + ' ' + t.ha_help, link: { href: '/einstellungen#integrations-title', label: t.ha_integrations } },
				{ title: t.admin_page_title, text: t.admin_help_description },
				{ title: t.icon_settings_title, text: t.icon_help, link: { href: '/einstellungen#app-icon', label: t.icon_settings_title } },
				{
					title: 'Einhandbedienung',
					text: 'Groly ist für die Bedienung mit einer Hand ausgelegt. Neue Items erscheinen unten und Listen wachsen nach oben; auch Navigation und Dialoge öffnen sich von unten.'
				},
				{
					title: 'Offline & Synchronisation',
					text: 'Du kannst ohne Internet weiterarbeiten. Änderungen bleiben auf deinem Gerät gespeichert und werden automatisch synchronisiert, sobald du wieder online bist.'
				},
				{
					title: 'Kontosicherheit',
					text: 'Ein Passwortwechsel meldet deine anderen Geräte ab und macht alte Zurücksetzungslinks ungültig. Beim Zurücksetzen des Passworts werden alle bisherigen Sitzungen abgemeldet. Nach dem Abmelden erhält dieses Gerät keine Push-Nachrichten mehr für das Konto; nach erneuter Anmeldung werden sie wieder aktiviert. Private Offline-Daten und ausstehende Änderungen bleiben deinem Konto zugeordnet.'
				},
				{
					title: 'Sprache',
					text: 'Anmeldung und Einladungsseite erscheinen bei deutscher Browsersprache auf Deutsch, sonst auf Englisch. Nach der Anmeldung kannst du die Sprache in den Einstellungen wählen; die Auswahl wird für dein Konto gespeichert.'
				},
				{
					title: 'Updates',
					text: 'Ist ein Update verfügbar, erscheint oben ein Pfeil. Tippe ihn an und lade Groly über den angezeigten Dialog neu.'
				},
				{
					title: 'Datums- und Uhrzeitformat',
					text: 'Beide Formate findest du unter Einstellungen → Allgemein. Groly ermittelt die ersten Werte anhand der Regionseinstellung deines Browsers und speichert sie im Konto. Die Auswahl gilt in der ganzen App und auf deinen anderen Geräten.'
				},
				{
					title: 'Sicherung vor Versionswechseln',
					text: 'Vor dem ersten Start einer neuen Serverversion sichert Groly Datenbank und hochgeladene Bilder geprüft im Ordner backups neben der Datenbank. Dafür muss ausreichend freier Speicher vorhanden sein. Schlägt die Sicherung fehl, bleibt der Start gesperrt; die Ursache steht im Container-Log. Sicherungen werden nie automatisch gelöscht. Zum Wiederherstellen Groly stoppen, Datenbank und Bilder aus derselben Sicherung zurückspielen und das passende vorherige Image starten. Die vollständigen Schritte stehen in der Upgrade-Anleitung für Betreiber.'
				},
				{
					title: 'Schnellzugriff',
					text: t.shortcut_help_details,
					link: { href: '/einstellungen/schnellzugriff', label: 'Schnellzugriffe einrichten' }
				},
				{
					title: 'Bildschirm anlassen',
					text: 'Groly kann den Bildschirm beim Einkaufen, Kochen mit Rezept oder Meditieren wach halten. Jeder Bereich lässt sich einzeln in den Einstellungen aktivieren.',
					link: { href: '/einstellungen', label: 'In den Einstellungen verwalten' }
				}
			]
		},
		{
			section: 'Listen',
			svg: `<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>`,
			items: [
				{ title: t.sort_mode_title, text: t.lists_sort_help },
				{
					title: 'Öffnen, bearbeiten & sortieren',
					text: 'Tippe eine Liste zum Öffnen an. Halte eine eigene Liste gedrückt, um Name, Zusatzinfo, Icon, Artikelsortierung und Standort zu bearbeiten. Fertig führt zurück zum Editor. Speichern übernimmt deine Änderungen. Abbrechen verwirft sie.'
				},
				{
					title: 'Checklisten',
					text: 'Tippe unter „Listen“ auf + und wähle unter „Listentyp“ die Checkliste. Halte die Liste in der Übersicht gedrückt, um sie zu duplizieren oder alle Einträge wieder zu öffnen. Über die Eingabeleiste kannst du mehrere Einträge nacheinander hinzufügen. Beim Wechsel des Abschnitts bleibt die Tastatur beim Tippen offen. Beim Anlegen und Bearbeiten kannst du eine optionale Notiz hinzufügen. Die Checkliste zeigt eine Vorschau. Über die drei Punkte können auch Personen mit Leserechten die ganze Notiz öffnen. Beim Duplizieren werden Notizen übernommen. Abgehakte Einträge bleiben an ihrem Platz. Über + und „Neuer Abschnitt …“ legst du einen Abschnitt mit seinem ersten Eintrag an. Mit „Als Standard festlegen“ wählst du ihn für künftige Einträge. Bei einem vorhandenen Abschnitt findest du die Aktion nach der Auswahl direkt im Abschnittsmenü. Ohne Standard wählt Groly auf diesem Gerät den Abschnitt, in dem du zuletzt einen Eintrag zu dieser Checkliste hinzugefügt hast. Im Kopf siehst du, wie viele Einträge erledigt sind. Tippe auf den Fortschritt, um alle oder nur offene Einträge anzuzeigen. Unter „Verwalten“ und „Abschnitte“ kannst du Abschnitte anlegen, umbenennen, verschieben, entfernen und als Standard festlegen. Unter „Sortieren“ verschiebst du Abschnitte und Einträge. Erledigte Einträge bleiben abgehakt. „Einträge löschen“ startet mit einer leeren Auswahl. Tippe Einträge an oder nutze „Abgehakte auswählen“ und bestätige die Anzahl. „Alle Häkchen entfernen“ öffnet die erledigten Einträge wieder. „Fertig“ führt zurück zu „Verwalten“. Auch nach dem Löschen oder Zurücksetzen kannst du dort direkt die nächste Aktion wählen. Mit „Schließen“ oder einem Tipp außerhalb des Menüs kommst du zurück zur Checkliste. Wische für einen einzelnen Eintrag nach links und tippe auf „Löschen“. Kurz danach kannst du das rückgängig machen. Über die drei Punkte neben einem Eintrag kannst du ihn verschieben, eine persönliche Erinnerung setzen oder ihn mit dem Stern speichern. Über den Stern in der Eingabeleiste und „Favorit hinzufügen“ kannst du auch direkt einen Favoriten speichern. Gespeicherte Einträge kannst du in jeder Checkliste hinzufügen. Für einen Push muss die Erinnerung zuerst mit dem Server synchronisiert sein.'
				},
				{
					title: 'Teilen & Benachrichtigungen',
					text: 'Halte eine Liste gedrückt und öffne „Teilen & Mitglieder“, um Nutzer einzuladen oder Zugriffe zu verwalten. Deine ungespeicherten Listeneingaben bleiben bei der Rückkehr erhalten. Einladungen und Mitgliederänderungen gelten direkt im Teilen-Dialog. Benachrichtigungen für eine geteilte Liste änderst du im Editor und bestätigst mit Speichern.'
				},
				{
					title: 'Standorterkennung',
					text: 'Hinterlege beim Bearbeiten einer Liste einen Standort und Groly kann sie beim Öffnen der App oder bei der Rückkehr aus dem Hintergrund innerhalb von 100 m automatisch öffnen. Beim Antippen einer Push-Erinnerung öffnet sich stattdessen deren Ziel, zum Beispiel der passende Tracker. Dein GPS-Standort bleibt auf dem Gerät; nur Adresssuchen werden an OpenStreetMap gesendet.',
					link: { href: '/einstellungen?expand=location', label: 'Standorterkennung aktivieren' }
				},
				{
					title: 'Standortfreigabe auf dem iPhone',
					text: 'Wenn die installierte Groly-App wiederholt nach deinem Standort fragt, öffne dieselbe Groly-Adresse in Safari. Stelle im Seitenmenü unter „Website-Einstellungen“ → „Standort“ → „Erlauben“ ein. Prüfe auch in den iPhone-Einstellungen unter „Datenschutz & Sicherheit“ → „Ortungsdienste“ → „Safari-Websites“ (oder Groly, falls aufgeführt), ob „Beim Verwenden der App“ aktiviert ist. Falls die Nachfragen bleiben, kann eine erneute Installation der Home-Bildschirm-App nach der Freigabe helfen. Gehe vor dem Entfernen online und warte, bis alle ausstehenden Änderungen synchronisiert sind; nicht synchronisierte Änderungen können verloren gehen. Entferne anschließend die Home-Bildschirm-App und füge sie über dieselbe Safari-Adresse wieder hinzu. Das Berechtigungsverhalten kann je nach iOS-Version abweichen.'
				},
				{
					title: 'Listenansicht',
					text: 'Du bevorzugst kompakte Zeilen statt Kacheln? Aktiviere die Listenansicht in den Einstellungen. Artikel stehen in einer gemeinsamen Karte mit feinen Trennlinien, Kategorie-Icons links und Mengen rechts. Lange Namen werden umgebrochen. Antippen hakt einen Artikel ab, langes Drücken öffnet die Bearbeitung. Erledigte Artikel bleiben in einer eigenen einklappbaren Gruppe darüber.',
					link: { href: '/einstellungen', label: 'Listenansicht auswählen' }
				}
			]
		},
		{
			section: 'Items',
			svg: `<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><polyline points="3 6 4 7 6 5"/><polyline points="3 12 4 13 6 11"/><polyline points="3 18 4 19 6 17"/>`,
			items: [
				{
					title: 'Items hinzufügen',
					text: 'Trenne mehrere Items durch Kommas, zum Beispiel „2x Milch, 500 g Hackfleisch, Brot“. Mengenangaben am Anfang werden automatisch erkannt. Bei leerer Eingabe erscheinen häufig verwendete Artikel, die noch auf der Liste fehlen. Beim Tippen wird dein Verlauf durchsucht. Tippe einen Vorschlag an, um ihn mit der eingetragenen Menge hinzuzufügen; ein kurzer Haken bestätigt die Aktion. Suchtreffer, die schon auf der Liste stehen, tragen einen kleinen Haken und lassen sich über die Vorschläge nicht erneut hinzufügen.'
				},
				{
					title: 'Verwenden & bearbeiten',
					text: 'Tippe ein Item zum Abhaken an. Halte es zum Bearbeiten oder Löschen gedrückt. Wähle in „Item bearbeiten“ oben eine andere Einkaufsliste und tippe auf „Speichern“, um das Item zu verschieben. Zur Auswahl stehen Listen mit Schreibrechten. Offline kannst du bereits auf diesem Gerät geladene Listen wählen. Wische einen langen Namen seitlich, um ihn vollständig zu sehen.'
				},
				{
					title: 'Kategorien',
					text: 'Groly erkennt Artikel automatisch und zeigt passende Kategorie- oder Produktsymbole. Halte einen Artikel gedrückt, um seine Kategorie zu ändern oder zu „Automatisch“ zurückzukehren. Groly merkt sich deine Auswahl für gleich benannte Artikel. Unter Einstellungen → Einkaufslisten → Artikel sortieren wählst du, wie offene Artikel angezeigt werden: nach Kategorie, A–Z, Z–A oder ohne Sortierung. Bei Kategoriesortierung kannst du die Kategorien am Griff verschieben oder die Position durch Antippen des Griffs auswählen. Für eine eigene Liste schaltest du im Listeneditor „Einstellungen übernehmen“ aus und wählst dort die gewünschte Sortierung.',
					link: { href: '/einstellungen/kategorien', label: 'Artikelsortierung festlegen' }
				},
				{
					title: 'Favoriten',
					text: 'Halte ein Item gedrückt und tippe auf den Stern neben der Menge. Über + → Favoriten fügst du gespeicherte Items schnell hinzu; langer Druck öffnet die Bearbeitung für Name, Menge und Kategorie. Speichere deine Änderungen oder brich ab; Entfernen öffnet eine separate Rückfrage. Bereits vorhandene Einkaufsartikel bleiben unverändert. Favoriten folgen deiner Einkaufslistenansicht: Kacheln oder kompakte Zeilen mit feinen Trennlinien. Ein grüner Punkt markiert Artikel, die bereits auf der Liste stehen; ein kurzer Haken bestätigt das Hinzufügen. Einmal auf diesem Gerät geladene Favoriten funktionieren auch offline. Änderungen werden beim Wiederverbinden synchronisiert.'
				}
			]
		},
		{
			section: 'Tracker',
			svg: `<path d="M3 3v18h18"/><path d="m7 15 3-3 3 2 4-5"/>`,
			items: [
				{
					title: 'Heute & Verlauf',
					text: 'Der gemeinsame Tracker-Header enthält Heute, Verlauf und – falls aktiviert – Ernährung. Der aktive Tab nutzt deine Theme-Farbe, Ernährung ist orange. Das Menü ist in allen drei Ansichten erreichbar; mit den Pfeilen unter dem Header wechselst du im Verlauf und bei Ernährung das Datum. Über + öffnest du das Quick-Log. Tippe eine Tracker-Karte an, um sie aufzuklappen und ihre Einträge zu verwalten. Der Verlauf fasst deine Daten nach Tag, Woche oder Monat in einer gemeinsamen Karte zusammen. Neutrale Bereichsüberschriften und feine Trennlinien gliedern den Verlauf; Trackerfarben kennzeichnen die Diagramme. Vorhandene Auf- und Zuklappfunktionen bleiben erhalten. Bereiche ohne relevante Daten werden ausgeblendet.'
				},
				{
					title: 'PDF-Export',
					text: 'Wähle im Verlauf über den PDF-Export Zeitraum und Berichtsbereiche. Zum Laden der Berichtsdaten ist eine Serververbindung nötig. Schlägt der Export fehl, bleibt deine Auswahl im Dialog erhalten und du kannst es nach dem Verbinden erneut versuchen.'
				},
				{
					title: 'Supplements & Erinnerungen',
					text: 'Lege Supplements unter „Verwalten“ mit Name, Einheit und optionalen Nährstoffen an. Wenn du beim Loggen nach Häufigkeit sortierst, behalten die Supplement-Kacheln ihre Positionen. Die Reihenfolge aktualisiert sich beim nächsten Öffnen der Log-Übersicht. Über die Glocke planst du Erinnerungen; ein Log bis zu 45 Minuten vorher erledigt den zeitlich passendsten Reminder. Tippe im Header auf den heutigen Erinnerungsstatus, um kompakte Einnahmezeilen aufzuklappen. Die vollständige aktuelle Woche öffnet sich zum heutigen Tag gescrollt. Alle Tage sind frei scrollbar, während die Statuszeile sichtbar bleibt. Eingenommene Supplements sind am jeweiligen Datum durchgestrichen; tippe auf eine heutige Zeitgruppe, um ihren Erinnerungsstatus zu ändern. Derselbe Wochenplan ist auch unter Verwalten verfügbar.',
					link: { href: '/tracker/verwalten', label: 'Verwalten öffnen' }
				},
				{
					title: 'Wasser',
					text: 'Aktiviere Wasser unter „Verwalten“ und trage über die Karte eine Vorgabe oder eigene Menge ein. Lege ein Tagesziel fest und klappe die Karte auf, um Einträge zu prüfen oder zu löschen.'
				},
				{
					title: 'Koffein',
					text: 'Speichere deine üblichen Getränke und trage sie über die Koffein-Karte ein. Groly erfasst Milliliter und Koffein bis zum Tageslimit; Getränke und Limit bearbeitest du unter „Verwalten“.'
				},
				{
					title: 'Meditation',
					text: 'Wähle eine Vorgabe oder eigene Dauer und starte den Timer. Vorbereitungszeit, Klänge, Tagesziel und die Wochentage für Erinnerungen stellst du unter „Verwalten“ ein; auch ein vorzeitiges Ende wird gespeichert.'
				},
				{
					title: 'Stimmungstagebuch',
					text: 'Erfasse Stimmung und Tagesenergie auf einer Skala von 1 bis 5 und ergänze optional Gefühle, Aktivitäten, Kontexte, Dankbarkeit oder eine Notiz. Die abgeschlossene Vorwoche erscheint ab vier Einträgen als sachlicher Rückblick und bleibt im Wochenverlauf verfügbar. Die Karte auf „Heute“ kannst du direkt ausblenden oder unter „Verwalten“ abschalten.'
				},
				{
					title: 'Ernährung',
					text: 'Erfasse Mahlzeiten per Produktsuche, Barcode oder mit vollständigen eigenen Nährwerten. Die Tagesbilanz zeigt Kalorien und Makros auf einen Blick; einzelne Zutaten und Gerichtsvorlagen kannst du in den Favoriten anlegen und verwalten. Tagesziele kannst du manuell setzen oder bewusst aus dem Bedarfsrechner übernehmen. Rezepte ordnest du einmal Nährwerten zu und trackst sie danach portionsweise. Über den unteren Tracker-Button gelangst du zurück zur Tracker-Übersicht.'
				}
			]
		},
		{
			section: 'Rezepte',
			svg: `<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>`,
			items: [
				{
					title: 'Anlegen oder importieren',
					text: 'Über + legst du ein Rezept selbst an oder importierst es von jeder öffentlichen Rezeptseite mit kompatiblen strukturierten Rezeptdaten. Lässt sich eine Seite nicht importieren, zeigt Groly einen Hinweis. Wähle bei einem neuen Rezept „Rezept aus Text einfügen“ oder füge Zutaten und Schritte getrennt ein. Prüfe die Angaben vor dem Speichern. Nährwertangaben stehen in der Beschreibung. Tippe eine Zutat pro Zeile (z. B. 400 g Mehl), nutze die Einheitenleiste und drücke Enter für die nächste Zutat oder den nächsten Schritt.'
				},
				{
					title: 'Kochen & einkaufen',
					text: 'Beim Kochen bleiben alle Zutaten lesbar. Über die Einkaufstasche wählst du Zutaten und die Ziel-Einkaufsliste aus und bestätigst unten. Die Zutatenauswahl wird pro Rezept gemerkt, auch nach dem Hinzufügen. Abgewählte Zutaten stehen beim nächsten Öffnen unter den ausgewählten; während der Auswahl bleiben die Zeilen an ihrem Platz. Im Dialog kannst du auch eine neue Liste anlegen.'
				},
				{
					title: 'Wochenplan',
					text: 'Plane mehrere Mahlzeiten pro Tag, passe die Portionen an und übertrage ein Gericht oder die ganze Woche in eine Einkaufsliste. Neue Pläne verwenden deinen lokalen Kalendertag. Ältere, vom Datumsfehler betroffene Einträge können nach dem Update auf 1.0 einen Tag früher erscheinen; verschiebe sie auf den gewünschten Tag.'
				},
				{
					title: 'Ordnen & merken',
					text: 'Der gemeinsame Header enthält Rezepte und Wochenplan. Die Suche öffnet sich unter den Tabs; beim Wechsel zum Wochenplan schließen sich Suche und Filter. Rezepte sind nach Kategorie gruppiert. Wähle oder erstelle eine Kategorie unter dem Foto beim Anlegen oder Bearbeiten, in der Vorschau beim URL-Import oder über die Kategorie auf dem Rezeptfoto. Bei einem Rezept ohne Kategorie öffnest du „Mehr“ und wählst „Kategorie ändern“. Tags fügst du über dasselbe Menü hinzu oder bearbeitest sie dort. Jedes Rezept kann einer Kategorie angehören. Die Übersicht zeigt auch Rezepte ohne Kategorie. Über „Sortierung“ und „Kategorien verwalten“ kannst du Kategorien anlegen, umbenennen, verschieben und entfernen. Rezepte aus einer entfernten Kategorie findest du unter „Ohne Kategorie“. Bestehende Favoriten findest du in der Kategorie „Favoriten“. Über Tags kannst du kategorienübergreifend filtern. „Heute gekocht“ aktualisiert den Kochverlauf; über das Sortiermenü änderst du die Reihenfolge der Rezepte.'
				},
				{
					title: 'Rezepte offline',
					text: 'Bereits geöffnete Rezepte bleiben mit Zutaten und Schritten offline verfügbar. Noch nicht auf diesem Gerät gespeicherte Rezepte zeigen einen Offline-Hinweis mit einer Schaltfläche zum erneuten Laden.'
				}
			]
		}
	]);

	let openSection = $state<number | null>(null);
	let reduceMotion = $state(false);

	onMount(() => {
		const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		const updateMotionPreference = () => reduceMotion = mediaQuery.matches;
		updateMotionPreference();
		mediaQuery.addEventListener('change', updateMotionPreference);
		return () => mediaQuery.removeEventListener('change', updateMotionPreference);
	});

	function toggleSection(i: number) {
		openSection = openSection === i ? null : i;
	}
</script>

<!-- Backdrop -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="fixed inset-0 z-40" style="background-color: rgba(0,0,0,0.6)" onclick={onClose}></div>

<!-- Modal -->
<div
	class="fixed left-0 right-0 bottom-0 z-50 max-w-[430px] mx-auto rounded-t-3xl pt-4 pb-6 flex flex-col"
	style="background-color: var(--modal-bg); max-height: 88dvh"
	role="dialog"
	aria-modal="true"
	aria-labelledby="info-modal-title"
>
	<!-- Handle -->
	<div class="flex justify-center mb-4 shrink-0">
		<div class="w-10 h-1 rounded-full" style="background-color: var(--color-surface-high)"></div>
	</div>

	<!-- Header -->
	<div class="px-6 mb-4 shrink-0">
		<h2 id="info-modal-title" class="text-lg font-bold" style="color: var(--color-on-surface)">
			{lang === 'en' ? 'How to use' : 'Bedienung'}
		</h2>
		<p class="text-xs mt-0.5" style="color: var(--color-on-surface-variant)">
			{lang === 'en' ? 'Choose a topic' : 'Thema auswählen'}
		</p>
	</div>

	<!-- Sections -->
	<div class="px-4 overflow-y-auto overscroll-contain min-h-0 flex-1">
		<div class="rounded-2xl overflow-hidden divide-y divide-white/[0.08]" style="background-color: var(--bubble-container-bg); border: 1px solid var(--bubble-container-border)">
			{#each sections as sec, i (sec.section)}
				<section>
					<h3>
						<button
							type="button"
							id={`info-heading-${i}`}
							aria-expanded={openSection === i}
							aria-controls={`info-panel-${i}`}
							onclick={() => toggleSection(i)}
							class="w-full flex items-center gap-3 px-4 active:opacity-70 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
							style="height: 44px; --tw-ring-color: var(--color-primary)"
						>
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none"
							     stroke="var(--color-primary)" stroke-width="2"
							     stroke-linecap="round" stroke-linejoin="round" class="shrink-0" aria-hidden="true">
								{@html sec.svg}
							</svg>
							<span class="flex-1 text-left text-sm font-medium" style="color: var(--color-on-surface)">{sec.section}</span>
							<svg width="16" height="16" viewBox="0 0 24 24" fill="none"
							     stroke="var(--color-on-surface-variant)" stroke-width="2"
							     stroke-linecap="round" stroke-linejoin="round" class="shrink-0"
							     aria-hidden="true"
							     style="transition: transform {reduceMotion ? 0 : 180}ms cubic-bezier(0.2, 0, 0, 1); transform: rotate({openSection === i ? 90 : 0}deg)">
								<polyline points="9 18 15 12 9 6"/>
							</svg>
						</button>
					</h3>

					{#if openSection === i}
						<div
							id={`info-panel-${i}`}
							role="region"
							aria-labelledby={`info-heading-${i}`}
							transition:slide={{ duration: reduceMotion ? 0 : 180 }}
						>
							{#each sec.items as item}
								<div class="py-3.5 pl-12 pr-4" style="border-top: 1px solid var(--color-outline-variant)">
									<h4 class="text-sm font-semibold leading-snug mb-1" style="color: var(--color-on-surface)">{item.title}</h4>
									<p class="text-sm leading-[1.5]" style="color: var(--color-on-surface-variant)">{item.text}</p>
									{#if item.link}
										<a href={item.link.href} onclick={onClose}
										   class="text-[13px] font-semibold mt-1.5 inline-block focus-visible:outline-none focus-visible:underline"
										   style="color: var(--color-primary)">{item.link.label}</a>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</section>
			{/each}
		</div>
	</div>

	<!-- Close button -->
	<div class="px-4 mt-4 shrink-0">
		<button
			type="button"
			onclick={onClose}
			class="w-full py-3.5 rounded-full text-sm font-semibold focus-visible:outline-none focus-visible:ring-2"
			style="background-color: var(--bubble-interactive-bg); border: 1px solid var(--bubble-interactive-border); color: var(--color-on-surface-variant); --tw-ring-color: var(--color-primary)"
		>
			{lang === 'en' ? 'Done' : 'Fertig'}
		</button>
	</div>
</div>
