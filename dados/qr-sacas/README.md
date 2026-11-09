# QR Sacas - catálogo de códigos

Sacas-1-200.txt é o catálogo de QR Codes reais utilizado automaticamente pelo módulo QR Sacas. O arquivo é distribuído junto com a aplicação e contém os códigos extraídos dos PDFs originais em uma lista sequencial:

Saca 1
{"container_id":1652050,"facility_id":"SSC2","assignment":"1"}

Saca 2
{"container_id":5938612,"facility_id":"SSC2","assignment":"2"}

Each "Saca N" label corresponds to the assignment value. The JSON immediately below is the original QR payload and must remain unchanged. Its payload contains only container_id, facility_id and assignment.

## Original files and validation

The TXT files received from the extraction service remain preserved in originais/:
- QR1-25.txt: assignments 1 to 100.
- QR26-50.txt: assignments 101 to 200.

The consolidated file was rebuilt directly from those originals. All 200 payloads were checked individually. No assignment is missing or duplicated. Do not edit IDs or generate missing codes automatically.

## Application data backup

The application keeps imported module data in this browser's local storage.

To back up the module registration:
1. Open QR Sacas.
2. Use Exportar backup JSON.
3. Save the downloaded file in dados/qr-sacas/.

To restore on another browser/device, select the application backup JSON in the import field. This application backup is different from Sacas-1-200.txt, which stores only the extracted QR codes.

O catálogo Sacas-1-200.txt é versionado para que esteja disponível também no ambiente publicado. Os arquivos originais e demais backups operacionais permanecem ignorados pelo Git.