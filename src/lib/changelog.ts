// Neuesten Eintrag immer oben einfügen.
// Diese Änderungen werden im Update-Popup angezeigt.
export type ChangelogEntry = { version: string; intro?: { de: string; en: string }; de: string[]; en: string[] };
export const CHANGELOG: ChangelogEntry[] = [
	{
		version: '1.2.0-beta.2',
		de: [
			'Groly warnt nach 25 Minuten ohne Rückmeldung von Home Assistant.',
			'Mit der Groly-Integration 1.2.2 sendet Home Assistant nur noch alle 10 Minuten eine Statusmeldung. Listenänderungen werden weiterhin sofort gemeldet.'
		],
		en: [
			'Groly warns you after 25 minutes without a response from Home Assistant.',
			'With Groly integration 1.2.2, Home Assistant sends a status update every 10 minutes. List changes are still reported immediately.'
		]
	},
	{
		version: '1.2.0-beta.1',
		de: [
			'Gib eigene Einkaufslisten für Home Assistant frei. Artikel lassen sich in beiden Apps hinzufügen, bearbeiten und abhaken.',
			'Unter Einstellungen → Integrationen → Home Assistant kannst du die Installation über HACS starten, die Verbindung prüfen und Freigaben ändern.',
			'Optional kannst du einzelne Listen in Home Assistant mit Alexa verbinden und Artikel per Sprachbefehl hinzufügen.'
		],
		en: [
			'Share shopping lists you own with Home Assistant. Add, edit and check off items in either app.',
			'Go to Settings → Integrations → Home Assistant to start installation via HACS, check the connection and manage shared lists.',
			'Optionally pair individual lists with Alexa in Home Assistant to add items by voice.'
		]
	},
	{
		version: '1.1.5-beta.1',
		de: [
			'Rezepte lassen sich jetzt direkt aus kopierten Texten erstellen, beispielsweise aus Instagram-Beiträgen oder Webseiten. Groly erkennt Zutaten, Mengen, Portionen und Zubereitungsschritte automatisch.',
			'Vereinfachte Rezepteingabe mit einer Zeile pro Zutat und einer Schnellleiste für Einheiten und Brüche.',
			'Zutatenlisten und Zubereitungsschritte können auch getrennt eingefügt werden.',
			'Verbesserte Portionsberechnung bei Mengenangaben mit Brüchen.'
		],
		en: [
			'Create recipes directly from copied text, including Instagram posts and websites. Groly automatically recognizes ingredients, quantities, servings, and preparation steps.',
			'Simplified recipe entry with one line per ingredient and a quick-access bar for units and fractions.',
			'Ingredient lists and preparation steps can also be pasted separately.',
			'Improved serving calculations for fractional quantities.'
		]
	},
	{
		version: '1.1.1',
		de: [
			'Ist für eine Checkliste kein Standard festgelegt, wird beim Hinzufügen eines Eintrags der zuletzt verwendete Abschnitt vorausgewählt.',
			'In „Item bearbeiten“ kannst du einen Artikel in eine andere Einkaufsliste verschieben. Offline stehen bereits geladene Listen zur Auswahl.'
		],
		en: [
			'Checklists without a default section preselect the last section you used when adding an entry.',
			'Move an item to another shopping list from Edit item. Lists already loaded on your device are available offline.'
		]
	},
	{
		version: '1.1.0',
		de: [
			'Neu sind gemeinsame Checklisten mit Abschnitten, Notizen und Erinnerungen.',
			'Offene Einkaufsartikel lassen sich jetzt auch nach Name sortieren, von A bis Z oder von Z bis A.',
			'Rezepte in eigenen Kategorien organisieren.',
			'Wähle aus verschiedenen Datums- und Uhrzeitformaten.',
			'Supplement-Schnellerfassung und Kontodatenschutz verbessert.',
			'Die automatische Löschung abgehakter Einkaufsartikel nach 60 Tagen lässt sich deaktivieren.'
		],
		en: [
			'New shared checklists with sections, notes, and reminders.',
			'Open shopping items can now also be sorted by name, A–Z or Z–A.',
			'Organize recipes into custom categories.',
			'Choose from different date and time formats.',
			'Improved supplement quick logging and account privacy.',
			'The automatic removal of checked shopping items after 60 days can now be turned off.'
		]
	},
{
	"version": "1.0.0",
	"intro": {
		"de": "Groly 1.0 ist da! Nach vielen Ideen, Umbauten und Tests.",
		"en": "Groly 1.0 is here! After many ideas, redesigns, and tests."
	},
	"de": [
		"Einheitliche Navigation für Tracker, Ernährung, Rezepte und Wochenplan; übersichtlicherer Tages-, Wochen- und Monatsverlauf.",
		"Supplement-Erinnerungen zeigen die ganze Woche und bereits erledigte Einnahmen.",
		"Einstellungen, Adminbereich und Listenbearbeitung überarbeitet; Einladungs- und Resetlinks erneut abrufbar.",
		"Listen alphabetisch, nach letzter Änderung oder manuell sortieren. Deine manuelle Reihenfolge bleibt gespeichert.",
		"Optionale Listenansicht für Einkaufslisten und Favoriten mit gemeinsamen Zeilen und Trennlinien. Favoriten per Langdruck bearbeiten: Name, Menge und Kategorie ändern oder nach Rückfrage entfernen, auch offline. Kacheln bleiben die Standardansicht.",
		"Artikeleingabe mit häufigen Vorschlägen, Duplikatschutz und Hakenfeedback verbessert; Tracker und Supplements direkt über Schnellzugriffe loggen.",
		"Zuverlässigere Offline-Synchronisierung: abgehakte Artikel bleiben abgehakt, Favoriten funktionieren offline und Rezepte zeigen verständliche Hinweise.",
		"Kontowechsel, Anmeldung und Rezeptimport besser geschützt. Push-Erinnerungen öffnen zuverlässig ihr Ziel vor der Standortnavigation.",
		"Dunkles App-Icon als Standard; helles oder dunkles Icon mit Installationshilfe auswählbar.",
		"Aktualisierter technischer Unterbau und kleineres Docker-Image. Automatische Sicherungen schützen Datenbank und Bilder vor Versionswechseln.",
		"Datumsfehler im Wochenplan behoben. Bereits betroffene Einträge können einen Tag früher erscheinen und lassen sich auf den gewünschten Tag verschieben."
	],
	"en": [
		"Unified navigation for trackers, nutrition, recipes, and meal planning; clearer daily, weekly, and monthly history.",
		"Supplement reminders show the entire week and completed intakes.",
		"Redesigned settings, administration, and list editing; invitation and password reset links can be retrieved again.",
		"Sort lists alphabetically, by last update, or manually. Your manual order stays saved.",
		"Optional List view for shopping lists and favorites with shared rows and dividers. Long-press favorites to edit their name, quantity, and category, or remove them after confirmation, also offline. Tiles remain the default view.",
		"Improved item entry with frequent suggestions, duplicate prevention, and checkmark feedback; log trackers and supplements directly from shortcuts.",
		"More reliable offline sync: checked items stay checked, favorites work offline, and recipes show clear recovery messages.",
		"Better protection for account switching, sign-in, and recipe imports. Push reminders reliably open their destination before location-based navigation.",
		"Dark app icon by default; choose a light or dark icon with installation guidance.",
		"Updated core dependencies and a smaller Docker image. Automatic backups protect the database and images before version upgrades.",
		"Fixed meal-planning dates. Previously affected entries may appear one day earlier; move them to the intended day."
	]
},
	{
		version: '0.9.10',
		de: ['Englische Übersetzungen bei Einladungen, Meldungen und Bedienelementen ergänzt; Sprachwechsel nach dem Login korrigiert.'],
		en: ['Completed English translations for invitations, messages, and controls; fixed language switching after login.']
	},
	{
		version: '0.9.9',
		de: ['Login und Einladung: Deutsch bei deutscher Browsersprache, sonst Englisch.'],
		en: ['Login and invite pages: German for German browsers, English otherwise.']
	},
	{
		version: '0.9.8-hotfix.2',
		de: [
			'Behoben: Rezeptbilder werden auch importiert, wenn eine Website sie über separate Rezeptdaten referenziert',
			'Rezeptimport mit Chefkoch, BBC Good Food, Kitchen Stories und Lecker erneut geprüft'
		],
		en: [
			'Fixed: Recipe images are now imported when a website references them through separate recipe data',
			'Rechecked recipe imports with Chefkoch, BBC Good Food, Kitchen Stories, and Lecker'
		]
	},
	{
		version: '0.9.8-hotfix.1',
		de: [
			'Behoben: Öffentliche Rezept-URLs mit normalen Domainnamen werden wieder korrekt importiert'
		],
		en: [
			'Fixed: Public recipe URLs using regular domain names can be imported again'
		]
	},
	{
		version: '0.9.8',
		de: [
			'Rezeptimport repariert und an aktuelle Chefkoch-Rezeptdaten angepasst',
			'Import von weiteren Rezeptseiten robuster gemacht',
			'Verständlichere Fehlermeldungen bei nicht unterstützten Seiten'
		],
		en: [
			'Fixed recipe imports and added compatibility with Chefkoch’s current recipe data',
			'Improved import reliability for additional recipe websites',
			'Added clearer error messages for unsupported pages'
		]
	},
	{
		version: '0.9.7',
		de: [
			'Behoben: Sprachwahl und ausgeblendete Bereiche bleiben nach Neuladen und erneutem Anmelden gespeichert',
			'Behoben: Die Standardsprache richtet sich bei neuen Konten korrekt nach der Browsersprache'
		],
		en: [
			'Fixed: Language selection and hidden sections now persist after refreshing or signing in again',
			'Fixed: New accounts now correctly use the browser language as their default'
		]
	},
	{
		version: '0.9.6',
		de: [
			'Tracker-, Nutrition- und Verwalten-Ansichten umfassend überarbeitet und vereinheitlicht',
			'Quick Log und Erinnerungen übersichtlicher und einfacher bedienbar gestaltet',
			'Mood-Tracker um Tagesenergie und Wochenrückblick erweitert',
			'Zuverlässigkeit bei Supplement-Einträgen, Beständen und der Einkaufslisten-Eingabe auf iOS verbessert'
		],
		en: [
			'Redesigned and unified Tracker, Nutrition, and Manage views',
			'Made Quick Log and reminders clearer and easier to use',
			'Added daily energy and a weekly review to the Mood Tracker',
			'Improved reliability of supplement logging, stock tracking, and shopping list input on iOS'
		]
	},
	{
		version: '0.9.2',
		de: [
			'Artikel können direkt nacheinander hinzugefügt werden, ohne das Eingabefeld erneut anzutippen',
			'Neue Artikel erscheinen wieder zuverlässig in den Vorschlägen'
		],
		en: [
			'Add items consecutively without having to refocus the input',
			'New items now appear reliably in suggestions'
		]
	},
	{
		version: '0.9.1',
		de: [
			'Gängige Obst- und Gemüsesorten sowie alkoholische Getränke werden jetzt mit passenden Symbolen angezeigt'
		],
		en: [
			'Common fruit, vegetables, and alcoholic drinks now display matching icons'
		]
	},
	{
		version: '0.9.0',
		de: [
			'Zuverlässigere automatische Artikelerkennung auf Deutsch und Englisch mit 20 neuen spezifischen Symbolen',
			'Groly merkt sich persönliche Kategorie-Korrekturen und wendet sie bei gleichen Artikeln automatisch an',
			'Kategorie-Lernen, Einstellungen und Sortierungen funktionieren offline und werden sicher synchronisiert'
		],
		en: [
			'More reliable automatic item recognition in German and English with 20 new specific icons',
			'Groly remembers personal category corrections and applies them automatically to matching items',
			'Category learning, settings, and sorting work offline and synchronize safely'
		]
	},
	{
		version: '0.8.6',
		de: [
			'Neue Wochenplan-Übersicht für Supplement-Erinnerungen unter Verwalten — die ganze Woche auf einen Blick',
			'Tracker: frisch geloggte Einträge erscheinen zuverlässig, auch morgens nach langer Pause',
			'Supplement-Bestand kann nicht mehr unter 0 fallen',
			'Über-Dialog: optionaler „Kaffee ausgeben“-Link für alle, die Groly freiwillig unterstützen möchten'
		],
		en: [
			'New week-plan overview for supplement reminders under Manage — see the whole week at a glance',
			'Tracker: freshly logged entries now appear reliably, even in the morning after a long break',
			'Supplement stock can no longer drop below 0',
			'About dialog: optional "Buy me a coffee" link for anyone who would like to support Groly voluntarily'
		]
	},
	{
		version: '0.8.5',
		de: [
			'Neue Wochenplan-Übersicht für Supplement-Erinnerungen unter Verwalten — die ganze Woche auf einen Blick',
			'Tracker: frisch geloggte Einträge erscheinen zuverlässig, auch morgens nach langer Pause',
			'Supplement-Bestand kann nicht mehr unter 0 fallen'
		],
		en: [
			'New week-plan overview for supplement reminders under Manage — see the whole week at a glance',
			'Tracker: freshly logged entries now appear reliably, even in the morning after a long break',
			'Supplement stock can no longer drop below 0'
		]
	},
	{
		version: '0.8.4',
		de: [
			'Tracker-Logging optimiert und Code aufgeräumt'
		],
		en: [
			'Tracker logging improved and code cleanup'
		]
	},
	{
		version: '0.8.3-2',
		de: [
			'Push-Mitteilungen: erneuter Fix'
		],
		en: [
			'Push notifications: another fix'
		]
	},
	{
		version: '0.8.3-1',
		de: [
			'Push-Mitteilungen öffnen die richtige Seite zuverlässiger (auch aus dem Hintergrund)'
		],
		en: [
			'Push notifications open the correct page more reliably (also from the background)'
		]
	},
	{
		version: '0.8.3',
		de: [
			'Zuverlässigere Offline-Erkennung',
			'Fix: Push-Mitteilungen öffnen die richtige Seite'
		],
		en: [
			'More reliable offline detection',
			'Fix: push notifications open the correct page'
		]
	},
	{
		version: '0.8.2-1',
		de: [
			'Weiterer Scanner-Fix'
		],
		en: [
			'Another scanner fix'
		]
	},
	{
		version: '0.8.2',
		de: [
			'Barcode-Scanner: doppeltes Scannen desselben Artikels wird vermieden'
		],
		en: [
			'Barcode scanner: avoids scanning the same item twice'
		]
	},
	{
		version: '0.8.1-2',
		de: [
			'Nutrition-Verlauf: Einträge wurden nicht angezeigt, wenn nur Mahlzeiten und keine anderen Tracker genutzt wurden – behoben'
		],
		en: [
			'Nutrition history: entries were hidden when only meals and no other trackers were used – fixed'
		]
	},
	{
		version: '0.8.1-1',
		de: [
			'Push-Erinnerungen: Fix'
		],
		en: [
			'Push reminders: fix'
		]
	},
	{
		version: '0.8.1',
		de: [
			'Schnellere Zutaten-Eingabe bei Rezepten: mit Enter zur nächsten Zeile, leere Zeile wächst automatisch nach',
			'Ganze Zutatenliste auf einmal einfügen – wird automatisch in Menge, Einheit und Name zerlegt',
			'Rezept-Detailansicht aufgeräumt: Bewertung per Tipp-Popup, Nährwerte und Zeiten in einer kompakten Info-Zeile'
		],
		en: [
			'Faster ingredient entry for recipes: press Enter for the next row, empty row grows in automatically',
			'Paste a whole ingredient list at once – split into amount, unit and name automatically',
			'Tidier recipe detail view: tap-to-rate popup, nutrition and times in one compact meta line'
		]
	},
	{
		version: '0.8.0-2',
		de: [
			'Überarbeitete Nutrition-Karte in der Tracker-Übersicht'
		],
		en: [
			'Reworked nutrition card on the tracker overview'
		]
	},
	{
		version: '0.8.0-1',
		de: [
			'Nährwerte (Eiweiß/Fett/KH) jetzt direkt beim Anlegen einer Mahlzeit sichtbar',
			'Standard-Lebensmittel haben jetzt farbige Kategorie-Icons'
		],
		en: [
			'Macros (protein/fat/carbs) now shown directly when creating a meal',
			'Standard foods now have colored category icons'
		]
	},
	{
		version: '0.8.0',
		de: [
			'Neuer Nutrition Tracker: Kalorien- & Makro-Tagebuch mit Produktsuche, Tageszielen und Rezept-Tracking'
		],
		en: [
			'New nutrition tracker: calorie & macro diary with product search, daily goals and recipe tracking'
		]
	},
	{
		version: '0.7.16-1',
		de: [
			'Design-Feinschliff und übersichtlichere Stimmungs-Ansicht'
		],
		en: [
			'Design polish and clearer mood view'
		]
	},
	{
		version: '0.7.16',
		de: [
			'Neues Design: einheitliche transparente Bubbles mit dünnen Outlines'
		],
		en: [
			'New design: unified transparent bubbles with thin outlines'
		]
	},
	{
		version: '0.7.15',
		de: [
			'Rezepte: Favoriten, Bewertung, Tags und „Heute gekocht"-Verlauf',
			'Stimmung: optionale Dankbarkeits-Notiz pro Eintrag',
			'Kleinere Fixes in Rezept-Suche und Tracker-Verlauf'
		],
		en: [
			'Recipes: favorites, rating, tags and "Cooked today" history',
			'Mood: optional gratitude note per entry',
			'Minor fixes in recipe search and tracker history'
		]
	},
	{
		version: '0.7.11-2',
		de: [
			'Tracker-Verlauf (Woche/Monat): Gesamt-Werte direkt im Header sichtbar (Anzahl Getränke, Gesamt-Minuten)',
			'Max-Wert pro Tracker als dezente Linie über den Balken eingeblendet'
		],
		en: [
			'Tracker history (week/month): totals now shown directly in the header (drink count, total minutes)',
			'Peak value per tracker displayed as a subtle line above the bars'
		]
	},
	{
		version: '0.7.11-1',
		de: [
			'UI-Fixes auf der Tracker-Seite',
			'Bildschirm-anlassen-Toggles in den Einstellungen'
		],
		en: [
			'UI fixes on the tracker page',
			'Keep-screen-on toggles in Settings'
		]
	},
	{
		version: '0.7.11',
		de: [
			'Tracker-Verlauf komplett überarbeitet — neue Karten mit Adherence-Quoten, Tages-Heatmaps und Verlaufs-Grafiken (Woche & Monat)',
			'PDF-Export für Tracker-Daten — Zeitraum (7/30/90 Tage oder eigener) und Inhalte (Supplements, Tracker, Stimmung, Nährstoffe) wählbar',
			'Day-Ansicht zeigt jetzt auch geplante aber noch nicht genommene Supplements'
		],
		en: [
			'Tracker history completely reworked — new cards with adherence rates, daily heatmaps and trend graphs (week & month)',
			'PDF export for tracker data — selectable time range (7/30/90 days or custom) and sections (supplements, trackers, mood, nutrients)',
			'Day view now also shows planned supplements that have not been taken yet'
		]
	},
	{
		version: '0.7.10-2',
		de: ['Fix: Push-Erinnerungen'],
		en: ['Fix: push reminders'],
	},
	{
		version: '0.7.10-1',
		de: ['Fix: Push-Reminder'],
		en: ['Fix: push reminder'],
	},
	{
		version: '0.7.10',
		de: ['Push-Reminder zuverlässiger', 'Standort-Listenöffnung in jeder App-Ansicht'],
		en: ['Push reminder more reliable', 'Location-based list open from any view'],
	},
	{
		version: '0.7.9',
		de: ['Fix: Push-Reminder', 'Supplement-Katalog-Suche verbessert'],
		en: ['Fix: push reminder', 'Supplement catalog search improved'],
	},
	{
		version: '0.7.8-1',
		de: [
			'App-Icon-Farbe leicht aufgehellt für mehr Konsistenz mit der App-UI',
		],
		en: [
			'App icon color slightly lightened for better consistency with the in-app UI',
		],
	},
	{
		version: '0.7.8',
		de: [
			'Neue Hauptfarbe der App — über Einstellungen → Farbschema kann das alte Grün oder ein weiteres Schema gewählt werden',
			'App-Icon in neuer Farbe (bei Neu-Installation sichtbar)',
			'Tracker-Seite hat jetzt eine passendere URL',
		],
		en: [
			'New main app color — switch back to the old green or pick another scheme under Settings → Color scheme',
			'App icon refreshed to match the new color (visible on reinstall)',
			'Tracker page now uses a more fitting URL',
		],
	},
	{
		version: '0.7.7-4',
		de: [
			'Bugfix: Uhrzeit-Feld im Supplement-Log-Sheet ist nach Push-Klick aus geschlossener App nicht mehr leer',
		],
		en: [
			'Bugfix: time field in the supplement log sheet is no longer empty when opened via push from a closed app',
		],
	},
	{
		version: '0.7.7-3',
		de: [
			'Weiterer Fix für Push-Erinnerungen: Antippen öffnet jetzt auch dann zuverlässig das Log-Fenster, wenn die App im Hintergrund lief',
		],
		en: [
			'Further push reminder fix: tapping a reminder now reliably opens the log sheet even when the app was running in the background',
		],
	},
	{
		version: '0.7.7-2',
		de: [
			'Push-Erinnerungen für Supplements, Wasser und Meditation öffnen jetzt zuverlässig das passende Log-Fenster beim Antippen — vorher öffnete sich die App, das Eingabesheet aber nicht',
		],
		en: [
			'Tapping a supplement, water, or meditation push reminder now reliably opens the matching log sheet — previously the app would open without the entry sheet appearing',
		],
	},
	{
		version: '0.7.7-1',
		de: [
			'Bugfixes für Begrüßung und Tracker',
		],
		en: [
			'Bugfixes for greeting and tracker',
		],
	},
	{
		version: '0.7.7',
		de: [
			'Push-Erinnerungen führen jetzt direkt ins passende Log-Fenster: Klick auf eine Supplement-, Wasser-, Meditations- oder Mood-Erinnerung öffnet sofort den zugehörigen Eintrag — kein zusätzliches Tippen mehr nötig',
			'„Was ist neu"-Fenster nach Updates verschwindet nicht mehr von selbst, wenn die App im Hintergrund neu lädt — bleibt offen, bis du „Alles klar" tippst',
		],
		en: [
			'Push reminders now jump straight into the matching log sheet: tapping a supplement, water, meditation, or mood reminder opens the entry sheet immediately — no extra tap needed',
			"The \"What's new\" modal after an update no longer disappears when the app reloads in the background — it stays open until you dismiss it",
		],
	},
	{
		version: '0.7.6',
		de: [
			'Verbesserter Onboarding-Prozess: Neue User erhalten einen Invite-Link, mit dem sie direkt selbst ihr Passwort festlegen — kein Initialpasswort mehr nötig',
			'Admin kann für jeden User jederzeit einen neuen Invite- oder Reset-Link erzeugen',
			'Bugfix: Tracker-Eingabesheets (z.B. Koffein-Picker) liegen wieder korrekt über der unteren Navigationsleiste',
		],
		en: [
			'Improved onboarding: new users receive an invite link to set their own password directly — no more initial passwords',
			'Admins can generate a fresh invite or reset link for any user at any time',
			'Bugfix: tracker entry sheets (e.g. caffeine picker) now correctly overlay the bottom navigation bar',
		],
	},
	{
		version: '0.7.5',
		de: [
			'Bild-Upload für Rezepte (Foto aus Galerie oder Kamera, automatische Komprimierung)',
			'Standort-Picker für Listen über Karte mit Adresssuche',
			'Persönliche Begrüßung auf Tracker- und Hauptseiten',
			'Meditations-Sprüche nach den Sitzungen',
			'Aufgeräumte Codebase (interne Strukturverbesserungen)',
			'Bugfixes: Bild-Upload-Race, Meditation-Verlauf, MIME-Types, Map-Picker-Adresslabel',
		],
		en: [
			'Image upload for recipes (camera or gallery, automatic compression)',
			'Location picker for lists via map with address search',
			'Personal greeting on tracker and main pages',
			'Meditation quotes after sessions',
			'Cleaner codebase (internal structural improvements)',
			'Bugfixes: image upload race, meditation history, MIME types, map picker address label',
		],
	},
	{
		version: '0.7.3',
		de: [
			'Neu: Stimmungs-Tracker — Tagesstimmung (1–5) mit Aktivitäten (Sport, Hobbys, Soziales, Schlaf, Arbeit, Wetter) und Notiz erfassen, Verlauf einsehen, Push-Erinnerungen einrichten',
			'Meditations-Timer: Überzieh-Modus — wenn der Timer abläuft, läuft automatisch ein zweiter Timer hoch (bis 1 Stunde). So kannst du entscheiden, ob du nur die geplante Zeit speicherst oder die zusätzliche Zeit dazu zählst',
			'iOS-PWA: Untere Buttons sitzen tiefer und werden nicht mehr abgeschnitten — Status-Bar-Modus angepasst',
			'Seitenwechsel deutlich smoother — sanfter Übergang plus schnelleres Vorladen beim Antippen',
			'Tracker-Karten aufgeräumt: Mood-Eintrag ist Teil der Tracker-Sektion, einheitlicher Fortschrittsbalken (in der Stimmungsfarbe), dezentere Quick-Action-Buttons',
		],
		en: [
			'New: Mood tracker — log daily mood (1–5) with activities (sports, hobbies, social, sleep, work, weather) and a note, view history, set up push reminders',
			'Meditation timer: overtime mode — when the timer ends, a second timer counts up (up to 1 hour) so you can choose whether to save just the planned duration or include the extra time',
			'iOS PWA: bottom buttons sit lower and no longer get clipped — adjusted status-bar mode',
			'Page transitions are noticeably smoother — soft crossfade plus faster preloading on tap',
			'Tracker cards tidied up: mood entry is now part of the tracker section, uniform progress bar (in the mood color), more subtle quick-action buttons',
		],
	},
	{
		version: '0.7.2',
		de: [
			'Tracker-Erinnerungen manuell abhaken — bleibt jetzt gespeichert, auch nach App-Wechsel oder Neustart',
			'App-Updates werden automatisch im Hintergrund installiert',
		],
		en: [
			'Manually checking off tracker reminders now stays saved — even after switching apps or restarting',
			'App updates now install automatically in the background',
		],
	},
	{
		version: '0.7.1',
		de: [
			'Neues App-Icon: Einkaufskorb mit Tracker-Ringen — symbolisiert Einkaufsliste + Tracker-Funktionen',
		],
		en: [
			'New app icon: shopping basket with tracker rings — reflecting shopping list + tracker features',
		],
	},
	{
		version: '0.7.0-2',
		de: [
			'Datenbank-Fix für v0.7.0',
		],
		en: [
			'Database fix for v0.7.0',
		],
	},
	{
		version: '0.7.0-1',
		de: [
			'Fehlerbehebungen für v0.7.0',
		],
		en: [
			'Bug fixes for v0.7.0',
		],
	},
	{
		version: '0.7.0',
		de: [
			'Vergangene Supplement-Einträge können jetzt manuell nachgetragen werden — „+" im Verlauf-Tab öffnet ein Eingabeformular mit Datum, Uhrzeit, Menge und Notiz',
			'Notizen zu einzelnen Supplement-Logs hinzufügen (beim Schnell-Log und beim Bearbeiten)',
			'CSV-Export: Zeitraum-Filter (Komplett oder eigener Datumsbereich), korrekte lokale Uhrzeit im Export',
			'CSV-Import: Logs aus einer Datei importieren, unbekannte Supplemente werden übersprungen und gemeldet',
			'Zeitzone-Fix: Supplement-Verlauf zeigt jetzt immer die korrekte lokale Zeit, unabhängig vom Server-Standort',
		],
		en: [
			'Past supplement entries can now be logged manually — "+" in the history tab opens an input form with date, time, amount and note',
			'Add notes to individual supplement logs (in the quick-log sheet and when editing)',
			'CSV export: date range filter (complete or custom range), correct local time in the export',
			'CSV import: import logs from a file, unknown supplements are skipped and reported',
			'Timezone fix: supplement history now always shows the correct local time, regardless of server location',
		],
	},
	{
		version: '0.6.9',
		de: [
			'Bereiche überall in einheitliche Bubbles zusammengefasst',
			'Navigation „Supplements" umbenannt zu „Tracker"',
		],
		en: [
			'Sections grouped into single bubbles throughout the app',
			'"Supplements" nav renamed to "Tracker"',
		],
	},
	{
		version: '0.6.8',
		de: [
			'Mahlzeitenplaner: kompakte Bubble-Ansicht, Rezept per Langdruck entfernen',
			'Rezepte & Listen: einheitliches Bubble-Design',
			'Tracker History: Koffein- und Meditations-Monatsansicht aufklappbar (Getränketypen / Sitzungsdauern)',
			'UI-Verbesserungen & Designkonsistenz',
		],
		en: [
			'Meal planner: compact bubble layout, long-press to remove a recipe',
			'Recipes & lists: unified bubble design',
			'Tracker history: caffeine and meditation month view expandable (drink types / session durations)',
			'UI improvements & design consistency',
		],
	},
	{
		version: '0.6.7-1',
		de: [
			'Meditationstimer: Vorbereitungsphase zählt jetzt korrekt herunter und springt zuverlässig in die Hauptphase über',
		],
		en: [
			'Meditation timer: preparation phase now counts down correctly and reliably transitions into the main phase',
		],
	},
	{
		version: '0.6.7',
		de: [
			'Neuer Meditationstimer: 5/10/15/20 min Schnellstart oder individuelle Dauer per Auswahlrad',
			'Vollbild-Timer mit Zen-Kreis, einstellbarer Vorbereitungszeit und konfigurierbarem Start-/End-Sound',
			'Tägliche Meditations-Erinnerungen per Push-Benachrichtigung',
			'Wochen- und Monatsansicht für Meditationszeiten im Verlauf — Wochenansicht aufklappbar',
			'Wenn ein Artikel von der erledigt-Liste zurückgeholt wird, gilt jetzt die Person, die ihn zurückgeholt hat, als Ersteller — so ist klarer wer ihn wieder auf die Liste gesetzt hat',
		],
		en: [
			'New meditation timer: 5/10/15/20 min quick-start or custom duration via picker wheel',
			'Full-screen timer with Zen circle, configurable preparation time, and start/end sound',
			'Daily meditation reminders via push notification',
			'Week and month view for meditation time in history — week view expandable per day',
			'When an item is restored from the checked-off list, the person who restored it now appears as the creator — making it clearer who put it back on the list',
		],
	},
	{
		version: '0.6.6-2',
		de: [
			'Rezeptbilder werden jetzt offline angezeigt',
			'Rezept-Cache robuster — Fehler beim Speichern werden jetzt erkannt',
		],
		en: [
			'Recipe images now display correctly when offline',
			'Recipe cache is more robust — errors during saving are now detected',
		],
	},
	{
		version: '0.6.6-1',
		de: [
			'Rezepte werden jetzt offline korrekt angezeigt',
			'Wasser- und Koffeintracker auch im Offline-Modus sichtbar',
		],
		en: [
			'Recipes now display correctly when offline',
			'Water and caffeine trackers visible in offline mode',
		],
	},
	{
		version: '0.6.6',
		de: [
			'Supplements Verwaltung: oranger Plus-Button und Zurück-Button zeigen deutlich, dass du im Verwaltungsmodus bist',
			'Offline-Modus: App lädt jetzt korrekt ohne Internet (kein ewiger Ladekreis mehr)',
			'Offline-Modus: Rezepte-Seite öffnet sich jetzt auch ohne Verbindung',
			'Tracking-Dialog: scrollt beim Öffnen automatisch nach unten',
			'Koffeintracker: Zeiteingabe optisch überarbeitet',
			'Icon-Auswahl: Darstellungsfehler beim Standard-Icon behoben',
			'Einkaufslisten: Artikelanzahl jetzt in Grau statt Grün',
		],
		en: [
			'Supplements manage mode: amber FAB and back button make it clear you\'re in management mode',
			'Offline mode: app now loads correctly without internet (no more endless spinner)',
			'Offline mode: recipes page now opens without a connection',
			'Tracking dialog: auto-scrolls to bottom when opened',
			'Caffeine tracker: time input visually improved',
			'Icon picker: fixed layout issue with default icon',
			'Shopping lists: item count now shown in grey instead of green',
		],
	},
	{
		version: '0.6.5',
		de: [
			'Pull-to-Refresh in der Einkaufsliste — nach unten ziehen zum manuellen Aktualisieren',
			'Wasser- und Koffein-Tracker werden jetzt auf allen Geräten korrekt angezeigt',
		],
		en: [
			'Pull-to-refresh on shopping lists — swipe down to manually refresh',
			'Water and caffeine trackers now display correctly across all devices',
		],
	},
	{
		version: '0.6.4',
		de: [
			'Koffein-History: Woche und Monat zeigen jetzt den Gesamtverbrauch — Wochenansicht aufklappbar mit Übersicht pro Tag',
			'Koffein-Log: Uhrzeit direkt beim Einloggen anpassbar',
			'Supplement-Erinnerungen: 30 Minuten vor dem Reminder eingenommen zählt als erledigt — Reminder lassen sich auch manuell abhaken',
			'Server offline: roter Punkt im Header wenn der Server nicht erreichbar ist',
		],
		en: [
			'Caffeine history: week and month now show total intake — week view expandable with per-day breakdown',
			'Caffeine log: time is now adjustable directly when logging a drink',
			'Supplement reminders: taking a supplement up to 30 min early counts as done — reminders can also be manually checked off',
			'Server offline: red dot in header when the server is unreachable',
		],
	},
	{
		version: '0.6.3',
		de: [
			'Koffeintracker: täglichen Koffeinkonsum erfassen, Tageslimit setzen und Getränke aus einem Katalog wählen — Standardmengen pro Getränk anpassbar',
		],
		en: [
			'Caffeine tracker: log your daily caffeine intake, set a daily limit, and choose drinks from a built-in catalog — customize default amounts per drink',
		],
	},
	{
		version: '0.6.2',
		de: [
			'Fix: Doppelte Benachrichtigungen bei Supplement- und Wasser-Erinnerungen behoben',
		],
		en: [
			'Fix: duplicate notifications for supplement and water reminders resolved',
		],
	},
	{
		version: '0.6.1',
		de: [
			'Bugfix: Startfehler bei Neuinstallation behoben — das Datenverzeichnis wurde auf manchen Systemen (z. B. Unraid) nicht korrekt beschreibbar gesetzt',
		],
		en: [
			'Fix: resolved startup crash on fresh installs where the data directory was not writable (e.g. Unraid)',
		],
	},
	{
		version: '0.6.0',
		de: [
			'Trinktracker: Wasseraufnahme täglich erfassen, Tagesziel setzen und Push-Erinnerungen einrichten',
			'Supplements: Sortierung nach Häufigkeit der Einnahme',
			'Rezepte: Detailansicht jetzt auch offline verfügbar',
			'Rezept-Import: Verständlichere Fehlermeldungen',
		],
		en: [
			'Water tracker: log daily water intake, set a daily goal, and configure push reminders',
			'Supplements: sort by frequency of use',
			'Recipes: detail view now available offline',
			'Recipe import: clearer error messages',
		],
	},
	{
		version: '0.5.9',
		de: [
			'Supplements: Hersteller wird in der Tagesansicht und im Log-Sheet angezeigt',
			'Supplements: Karten in der Tagesansicht etwas kompakter',
			'Neues Supplement: Close-Button beim Erstellen hinzugefügt',
		],
		en: [
			'Supplements: Brand is now shown in the daily view and log sheet',
			'Supplements: Cards in daily view are slightly more compact',
			'New supplement: Close button added when creating a supplement',
		],
	},
	{
		version: '0.5.7',
		de: [
			'Einkaufsliste: Automatische Synchronisation beim Zurückkehren aus dem Hintergrund',
			'Erledigtliste: Suche durchsucht jetzt auch erledigte Items',
			'Erledigtliste: Gleiche Produkte werden zusammengefasst',
			'Rezept-Ansicht: Portionen ändern skaliert die Zutaten jetzt dauerhaft korrekt',
			'Rezept-Ansicht: Navigationsleiste unten jetzt auch in der Rezept-Detailansicht sichtbar',
			'Push-Benachrichtigungen: Jedes Gerät hat jetzt eine eigene Verbindung — alle Geräte werden benachrichtigt, ohne dass ein Gerät dieselbe Nachricht mehrfach erhält',
			'Verschiedene Kleinigkeiten und Fehlerbehebungen',
		],
		en: [
			'Shopping list: automatically refreshes when you return from background',
			'Done list: search now also finds checked-off items',
			'Done list: duplicate products are now grouped',
			'Recipe view: changing servings now correctly scales and saves ingredients permanently',
			'Recipe view: bottom navigation bar now visible on the recipe detail page',
			'Push notifications: each device now has its own subscription — all devices receive notifications without duplicates on any single device',
			'Various minor improvements and fixes',
		],
	},
	{
		version: '0.5.6',
		de: ['Technische Verbesserungen und Fehlerbehebungen'],
		en: ['Technical bugfix'],
	},
	{
		version: '0.5.5',
		de: [
			'Push-Benachrichtigungen: Erinnerungen kommen jetzt zuverlässig zur richtigen Uhrzeit',
			'Wenn Push-Benachrichtigungen nicht funktionieren, erscheint jetzt ein hilfreicher Hinweis',
		],
		en: [
			'Push notifications: reminders now arrive reliably at the correct time',
			'If push notifications stop working, a helpful message now guides you to fix it',
		],
	},
	{
		version: '0.5.3',
		de: [
			'Supplement-Katalog: Admin-Bereich mit Katalog-Verwaltung (Nährstoffe, Einheit, Packungsgröße)',
			'Supplement-Katalog: Produktseite einfügen → Felder werden automatisch ausgefüllt',
			'Neues Supplement erstellen: Katalog-Suche mit Nährstoffübernahme',
		],
		en: [
			'Supplement catalog: admin section to manage catalog entries (nutrients, unit, package size)',
			'Supplement catalog: paste a product page URL to auto-fill catalog fields',
			'New supplement: search the catalog and import nutrients automatically',
		],
	},
	{
		version: '0.5.2',
		de: [
			'Mehrere Rezepte pro Tag im Wochenplan möglich',
			'Supplements: voreingestellte Einheiten pro Supplement wählbar',
			'Nochmal auf den Supplements- oder Rezepte-Button in der Navigation tippen wechselt zwischen den Tabs (Today/History bzw. Rezepte/Wochenplan)',
			'Neuer „Über Groly"-Eintrag im Menü mit Version, GitHub-Links und Feedback-Möglichkeit',
		],
		en: [
			'Multiple recipes per day in the meal planner',
			'Supplements: set a default unit per supplement',
			'Tap the active Supplements or Recipes button in the navigation bar again to toggle between tabs (Today/History or Recipes/Meal Plan)',
			'New "About" entry in the menu showing version, GitHub link, bug reports and feedback',
		],
	},
	{
		version: '0.5.1',
		de: [
			'Supplement-Erinnerungen: pünktlichere Zustellung, offene Alarme im Badge, vergangene durchgestrichen',
			'Push-Nachricht: Supplement-Name als Titel statt abgeschnittener langer Text',
			'Schnell-Log: Schließen- und Verwalten-Button unten',
			'Android: bessere Tastatur-Erkennung bei aktivem Passwortmanager',
		],
		en: [
			'Supplement reminders: more punctual delivery, pending count in badge, past reminders struck through',
			'Push notification: supplement name as title instead of truncated long text',
			'Quick log: close and manage buttons at the bottom',
			'Android: improved keyboard detection when a password manager toolbar is active',
		]
	},
	{
		version: '0.5.0',
		de: [
			'Supplement Tracker: Nahrungsergänzungsmittel erfassen, Nährstoffe aufsummieren, Lagerbestand tracken',
			'Verlauf: Tages-, Wochen- und Monatsansicht mit vollständiger Nährstoffaufschlüsselung',
			'Push-Erinnerungen: einstellbare Uhrzeiten pro Supplement',
			'Einstellungen: Supplements und Rezepte können jetzt pro Nutzer deaktiviert werden',
			'Navigation: überarbeitete untere Navigationsleiste mit klarerem aktivem Zustand',
			'Diverse Bugfixes',
		],
		en: [
			'Supplement Tracker: log supplements, auto-sum nutrients, track stock levels',
			'History: daily, weekly, and monthly view with full nutrient breakdown',
			'Push reminders: configurable daily reminders per supplement',
			'Settings: Supplements and Recipes can now be disabled per user',
			'Navigation: redesigned bottom navigation with clearer active state',
			'Various bug fixes',
		]
	},
	{
		version: '0.4.6',
		de: [
			'Eingabebereich: Favoriten- und Barcode-Button als kompakte Icon-Buttons – eine Zeile gespart',
			'Eingabefelder getauscht: Menge oben, Artikelname unten',
			'Favoriten-Panel: Items, die bereits unabgehakt in der Liste sind, zeigen einen grünen Punkt',
			'Changelog: Link zu GitHub Issues direkt im Changelog-Dialog',
			'Neue Liste: Standort kann jetzt auch beim Erstellen direkt gesetzt werden',
			'Toggle "Nach Erstellen teilen" optisch an den App-Standard angepasst',
		],
		en: [
			'Add item bar: favourites and barcode buttons are now compact icon buttons – one row saved',
			'Input fields swapped: quantity on top, item name below',
			'Favourites panel: items already in the list (unchecked) show a green dot on their tile',
			'Changelog: link to GitHub Issues added directly in the changelog dialog',
			'New list: location can now be set when creating a list, not just when editing',
			'Toggle "Share after creating" now matches the app\'s standard toggle style',
		]
	},
	{
		version: '0.4.5',
		de: [
			'Favoriten: Häufig gekaufte Items per langem Druck → Stern als Favorit speichern',
			'Favoriten-Panel über + → Favoriten öffnen und Items schnell zur Liste hinzufügen',
			'Favorisierte Items erkennt man am grünen Punkt auf der Kachel',
		],
		en: [
			'Favourites: long-press an item → tap the star to save it as a favourite',
			'Open the favourites panel via + → Favourites to quickly re-add items to your list',
			'Favourited items are marked with a small green dot on their tile',
		]
	},
	{
		version: '0.4.2',
		de: [
			'Wochenplan: Scroll-Fehler auf kleinen Bildschirmen und iOS behoben',
			'Pinch-to-Zoom in allen Browsern (inkl. Firefox iOS) deaktiviert',
		],
		en: [
			'Meal plan: fixed scrolling on small screens and iOS',
			'Pinch-to-zoom disabled across all browsers (including Firefox iOS)',
		]
	},
	{
		version: '0.4.1',
		de: [
			'Wochenplan: Scroll-Problem auf kleinen Bildschirmen behoben',
			'„Ganze Woche einkaufen"-Button in den Header verschoben (zwischen Pfeil und Edit)',
		],
		en: [
			'Meal plan: fixed scrolling on small screens',
			'"Shop entire week" button moved to the header (between arrow and edit)',
		]
	},
	{
		version: '0.4.0',
		de: [
			'Wochenplaner: Mahlzeiten für die ganze Woche planen',
			'Rezepte oder freien Text pro Tag eintragen, Portionen anpassen',
			'Zutaten einzelner Tage oder der ganzen Woche direkt zur Einkaufsliste hinzufügen',
			'Wochenplaner als Schnellzugriff konfigurierbar',
		],
		en: [
			'Weekly meal planner: plan your meals for the entire week',
			'Assign recipes or free text per day, adjust servings',
			'Add ingredients from individual days or the whole week directly to a shopping list',
			'Meal planner available as a quick access shortcut',
		]
	},
	{
		version: '0.3.5',
		de: [
			'Einstellungen: Übersichtlichere Gruppierung in Darstellung, Benachrichtigungen & Standort und Konto',
			'Neuer Toggle: Alle erledigten Items anzeigen (statt nur die letzten 16)',
			'Admin: Benutzerverwaltung kompakter und übersichtlicher',
		],
		en: [
			'Settings: cleaner grouping into Display, Notifications & Location, and Account sections',
			'New toggle: show all checked items instead of just the last 16',
			'Admin: user management UI more compact and easier to read',
		]
	},
	{
		version: '0.3.4',
		de: [
			'Zuletzt abgehakte Items: Anzeige von 16 statt 6 Einträgen',
		],
		en: [
			'Recently checked items: now shows 16 instead of 6 entries',
		]
	},
	{
		version: '0.3.3',
		de: [
			'Sicherheit: Rezeptimport prüft nun die tatsächliche IP hinter einem Hostnamen (DNS-Rebinding-Schutz)',
			'Sicherheit: Login-Rate-Limiting funktioniert jetzt korrekt hinter Reverse Proxies (Caddy, Nginx, Traefik)',
		],
		en: [
			'Security: recipe import now resolves and validates the actual IP behind a hostname (DNS rebinding protection)',
			'Security: login rate limiting now works correctly behind reverse proxies (Caddy, Nginx, Traefik)',
		]
	},
	{
		version: '0.3.2',
		de: [
			'Sicherheit: Ausstehende Einladungen erhalten keinen Schreibzugriff mehr auf Items und Benachrichtigungseinstellungen',
			'Sicherheit: Doppelte Einladungen lösen keine erneute Push-Benachrichtigung mehr aus',
			'Sicherheit: Admin-Passwortreset erzwingt jetzt eine Passwortänderung beim nächsten Login',
			'Fixes: Tipp-Effekt bleibt nicht mehr hängen wenn der Finger die Schaltfläche verlässt',
			'Fixes: Veraltete Daten können parallele Ladevorgänge nicht mehr überschreiben',
		],
		en: [
			'Security: pending invitations no longer grant write access to items or notification settings',
			'Security: duplicate invitations no longer trigger a repeated push notification',
			'Security: admin password reset now forces a password change on next login',
			'Fix: press effect no longer gets stuck when the pointer leaves a button',
			'Fix: stale data can no longer overwrite results from a newer load',
		]
	},
	{
		version: '0.3.1',
		de: [
			'Neue Listen-Ansicht: Items als kompakte Zeilen statt Kacheln – besonders praktisch auf kleinen Bildschirmen',
			'Aktivierbar unter Einstellungen → „Listen-Ansicht"',
			'Geräte mit kleinem Bildschirm (< 374\u202fpx) erhalten beim ersten Öffnen einer Liste einen Hinweis',
			'Einstellungen: Push-Benachrichtigungen und Listen-Ansicht jetzt aufklappbar',
		],
		en: [
			'New list view: items as compact rows instead of tiles — especially handy on small screens',
			'Enable it in Settings → "List view"',
			'Devices with a small screen (< 374\u202fpx) get a one-time hint when opening a list',
			'Settings: push notifications and list view sections are now collapsible',
		]
	},
	{
		version: '0.3.0',
		de: [
			'Standorterkennung: Liste öffnet sich automatisch, wenn du einen gespeicherten Supermarkt erreichst',
			'Standort pro Liste in den Listen-Einstellungen hinterlegbar – per Adresssuche oder aktuellem GPS-Standort',
			'Global in den Einstellungen aktivierbar, pro Liste einzeln deaktivierbar',
			'Funktioniert beim App-Start und beim Zurückwechseln aus dem Hintergrund',
			'Datenschutz: GPS-Standort verlässt nie das Gerät',
		],
		en: [
			'Location detection: a list opens automatically when you arrive at a saved store location',
			'Set a location per list in the list settings — via address search or current GPS position',
			'Enable globally in Settings, disable per list individually',
			'Works on app launch and when returning from background',
			'Privacy: your GPS location never leaves your device',
		]
	},
	{
		version: '0.2.9',
		de: [
			'Schnelleingabe: Mehrere Artikel auf einmal tippen, kommagetrennt – z.\u202fB. „2x Milch, 500g Hackfleisch, Brot"',
			'Mengenangaben am Anfang werden automatisch erkannt und dem Artikel zugeordnet',
			'Vorschau der erkannten Artikel direkt im Eingabefeld',
		],
		en: [
			'Quick entry: type multiple items at once, comma-separated — e.g. "2x Milk, 500g Ground beef, Bread"',
			'Quantities at the start of each item are recognized and assigned automatically',
			'Live preview of parsed items shown directly in the input',
		]
	},
	{
		version: '0.2.8',
		de: [
			'Rezepte: Abgewählte Zutaten werden gespeichert und beim nächsten Öffnen wiederhergestellt',
			'Praktisch für Gewürze & Co., die man immer vorrätig hat',
		],
		en: [
			'Recipes: deselected ingredients are saved and restored when you open the recipe again',
			'Handy for spices and staples you always have at home',
		]
	},
	{
		version: '0.2.7',
		de: [
			'Schnellzugriff: + Button lang drücken für bis zu 4 Shortcuts zu Listen oder dem Scanner',
			'Schnellzugriff in Einstellungen konfigurierbar (Name, Liste, Aktion)',
			'Bedienungshinweis für Schnellzugriff in der Hilfe ergänzt',
		],
		en: [
			'Quick access: long-press the + button for up to 4 shortcuts to lists or the scanner',
			'Quick access shortcuts configurable in Settings (name, list, action)',
			'Usage hint for quick access added to the help section',
		]
	},
	{
		version: '0.2.6',
		de: [
			'Barcode-Scanner: Offline-Status wird dauerhaft im Scanner-Fenster angezeigt',
			'Offline: Kein irreführendes „Produkt nicht gefunden" mehr bei fehlendem Internet',
		],
		en: [
			'Barcode scanner: offline status is now permanently shown in the scanner overlay',
			'Offline: no more misleading "product not found" when there is no internet connection',
		]
	},
	{
		version: '0.2.5',
		de: [
			'Barcode-Scan: Items per Kamera-Scan zur Einkaufsliste hinzufügen',
			'Push-Benachrichtigung bei neuen App-Versionen',
			'Bedienungshinweis: Lange Item-Namen per Swipe als Pop-Up anzeigen',
		],
		en: [
			'Barcode scan: add items to your shopping list by scanning barcodes',
			'Push notification when a new app version is available',
			'Usage hint: swipe long item names to show the full name in a popup',
		]
	},
	{
		version: '0.2.1',
		de: [
			'Changelog im Hamburger-Menü unter „Was ist neu" einsehbar',
			'Update-Popup zeigt Patch Notes jetzt nach dem Neustart statt davor',
		],
		en: [
			'Changelog now accessible in the hamburger menu under "What\'s new"',
			'Update popup now shows patch notes after restart instead of before',
		]
	},
	{
		version: '0.2.0',
		de: [
			'Kategorie-Sortierung kann jetzt pro Einkaufsliste individuell eingestellt werden',
			'Update-Popup zeigt jetzt an, was sich in der neuen Version geändert hat',
		],
		en: [
			'Category sorting can now be configured individually per shopping list',
			'Update popup now shows what changed in the new version',
		]
	},
];

export const LATEST_CHANGES = CHANGELOG[0];
