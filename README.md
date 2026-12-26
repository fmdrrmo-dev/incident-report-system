# Incident Report System

A responsive incident operations dashboard built with React and Vite.

## Features

- Incident maps using OpenStreetMap tiles with color-coded pins
- Incident category summary chart
- Operational statistics cards
- Recent incident table with status filters
- Incident register with searchable records, detail view, edit, and confirmed delete actions
- Incident records saved in browser local storage
- Editable inventory for hospitals, injury/complaint terms, incident categories/classifications, and barangay reference data
- Inventory changes are persisted in browser local storage and populate the corresponding incident-report fields
- Excel-compatible `.xls` exports for individual incidents and selected monthly or yearly periods
- Responsive desktop and mobile layouts
- Multi-step incident report workflow
- Incident category, classification, severity, location, reporter, and attachment capture
- Complete report review with a pinned incident map, patient injury-body diagrams, and uploaded attachment previews
- Print or save the reviewed report as PDF, and export a JSON report including attachment data
- Report submission confirmation

Incident exports are generated in the browser as Excel-compatible SpreadsheetML workbooks. Monthly and yearly exports include all matching saved records; individual exports are available from the record actions or detail view.

## Inventory storage

Inventory lists are stored in the browser under `incident-inventory` and shared with the incident-report form. This keeps the app key-free and usable with mock data, but it is not a shared server database: data is limited to the current browser profile and device. A hosted database requires a configured backend and database provider before records can be shared across operators.

## Incident Colors

- Red: Fire Incident
- Green: Medical Assistance
- Blue: Drowning Incident
- Yellow: Vehicular Incident

## Map data and default location

The dashboard, incident-entry, and review maps use OpenStreetMap tiles, attributed to OpenStreetMap contributors. Map data is updated by its upstream contributors; it is not a fixed or independently verified 2026 survey, and building detail depends on local OpenStreetMap coverage. New incident reports default to latitude `14.436561` and longitude `121.447919`.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL shown by Vite (normally `http://localhost:5173`).

## Production build

```bash
npm run build
npm run preview
```
