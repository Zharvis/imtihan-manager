# Datenschutz: Abstimmung mit der Schule

Entwurf als Gesprächsgrundlage, keine Rechtsberatung. Die technischen Angaben stammen aus dem Code. Punkte mit **[offen]** muss die Schule oder der Betreiber festlegen. Welche Landesregeln gelten, hängt vom Bundesland und vom Träger ab (öffentlich, privat, kirchlich, Verein).

## Rollen

- **Verantwortlicher:** die Schule bzw. ihr Träger. **[offen: Name, Kontakt, Datenschutzbeauftragte/r]**
- **Auftragsverarbeiter:** wer die App für die Schule betreibt. Dafür ist ein Vertrag nach Art. 28 DSGVO nötig, bevor echte Daten eingegeben werden. Betreibt die Schule die App selbst, entfällt dieser Vertrag, nicht aber der mit dem Hoster.
- **Unterauftragsverarbeiter:** Server-Hoster, S3-Anbieter für Backups, ggf. der Dienst hinter `ERROR_WEBHOOK_URL`. Bei aktivierter Google-Anmeldung ist auch Google beteiligt; Rolle und Übermittlung in Drittländer sind zu prüfen. **[offen: Anbieter, Serverstandort, Verträge]**

## Welche Daten verarbeitet werden

| Betroffene | Daten |
| --- | --- |
| Schülerinnen und Schüler | Vorname, Nachname, optionale Schülernummer, Klasse, Prüfungen mit Zeitpunkt, gezogene Fragen, Punkte, Bewertung je Kriterium, Freitextnotizen |
| Prüfende und Verwaltung | Name, E-Mail, Passwort (nur als Hash), bei Google-Anmeldung die Google-Konto-ID, Rolle, durchgeführte Prüfungen, IP-Adresse und Browserkennung der Sitzung |

Schülerinnen und Schüler haben keine Konten. Die App erzeugt keine Noten und kein Bestanden/Nicht bestanden. Sie verschickt keine E-Mails und bindet keine Tracking- oder Werbedienste ein.

Die Anmeldung mit Google ist optional und nur aktiv, wenn der Betreiber sie einrichtet. Google erfährt dann, wer sich wann bei der App anmeldet. Die App erhält Name und E-Mail-Adresse und speichert weder Google-Tokens noch Profilbild. Daten von Schülerinnen und Schülern gehen nicht an Google. **[offen: ob die Google-Anmeldung genutzt wird]**

- Freitextnotizen sollen nur die Prüfungsleistung betreffen, nichts zu Gesundheit, Familie oder Verhalten.
- Lassen Prüfungen oder Einrichtung auf die Religion eines Kindes schließen, können besondere Kategorien nach Art. 9 DSGVO betroffen sein. Dann Rechtsgrundlage und Datenschutz-Folgenabschätzung gesondert prüfen. **[offen]**

## Von der Schule festzulegen

1. **Zweck und Rechtsgrundlage**, je nach Träger z. B. Schulgesetz, Schulvertrag oder Einwilligung der Eltern. **[offen]**
2. **Speicherdauer** der Prüfungsergebnisse, z. B. bis Ende des Schuljahres. Die Vorgaben unterscheiden sich je nach Bundesland und Unterlage. **[offen]** Die App löscht nichts automatisch: Jemand muss die Löschung regelmäßig in der App ausführen. **[offen: wer, wann]**
3. **Aufbewahrung der Backups**, z. B. 30 Tage. **[offen]**
4. **Information** der Eltern, der Schülerinnen und Schüler und der Prüfenden nach Art. 13 DSGVO. **[offen: wer, wie, wann]**
5. **Verzeichnis von Verarbeitungstätigkeiten** (Art. 30) und Prüfung, ob eine Datenschutz-Folgenabschätzung (Art. 35) nötig ist. **[offen]**
6. **Geräte:** ob Prüfende eigene Geräte nutzen dürfen und wo CSV-Exporte und Ausdrucke liegen. **[offen]**
7. **Meldeweg** bei Datenpannen. Die Schule muss meldepflichtige Vorfälle binnen 72 Stunden melden (Art. 33), der Betreiber informiert sie deshalb unverzüglich. **[offen: Kontakte]**

## Anfragen von Betroffenen

- **Auskunft:** Die Seite der Schülerin oder des Schülers zeigt alle Prüfungen; einzelne Ergebnisse lassen sich drucken, die Ergebnisliste als CSV laden.
- **Berichtigung:** Stammdaten kann die Verwaltung ändern. Beendete Prüfungen kann sie wieder öffnen; das wird festgehalten.
- **Löschung:** Der Knopf „Tüm verilerini sil“ (alle Daten löschen) auf der Seite der Schülerin oder des Schülers entfernt die Person mit allen Prüfungen, Punkten und Notizen. Eine einzelne beendete oder abgebrochene Prüfung löscht die Verwaltung mit „Sil“ in der Ergebnisliste oder auf dieser Seite, alle beendeten und abgebrochenen einer Prüfung mit „Sonuçları sil“ auf der Seite der Prüfung. In älteren Backups bleiben die Daten, bis diese ablaufen. Nach dem Einspielen eines Backups muss erneut gelöscht werden.

## Technische und organisatorische Maßnahmen

- Daten jeder Einrichtung sind getrennt; der Server prüft die Zugehörigkeit bei jeder Anfrage.
- Prüfende sehen nur Prüfungen, die sie selbst durchgeführt haben. Nur die Verwaltung sieht alles.
- Konten gibt es nur auf Einladung. Entfernte Personen verlieren sofort den Zugriff.
- Passwort-Links gelten einmal und 24 Stunden; ein neues Passwort beendet alle Sitzungen.
- Übertragung per HTTPS. **[offen: nach der Einrichtung prüfen]**
- Tägliche Backups auf einem getrennten, nicht öffentlichen Speicher, mit Wiederherstellungstest. **[offen: Verschlüsselung und Zugriff]**
- Fehlermeldungen an den Webhook enthalten keine personenbezogenen Daten. Das Server-Log kann welche enthalten. **[offen: Zugriff und Aufbewahrung]**

Was die App nicht hat: Zwei-Faktor-Anmeldung und ein Protokoll darüber, wer welche Ergebnisse angesehen hat.
