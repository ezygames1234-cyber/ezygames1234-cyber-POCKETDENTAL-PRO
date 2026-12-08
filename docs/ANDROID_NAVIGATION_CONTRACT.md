# POCKETDENTAL PRO Android Navigation Contract

**Status:** contract definition for implementation; this does not claim that all destinations are implemented.

## Goals

- Keep Android native with Jetpack Compose.
- Give every clinic destination a stable, platform-independent identifier.
- Align destination names and ordering with the Web/PWA.
- Preserve patient-workspace navigation and predictable Android Back behavior.
- Never expose a destination as usable until its screen, repository/data source, loading and error states, authorization, and tests exist.
- Do not change authentication, Firestore data, Supabase data, or production configuration as part of navigation work.

## Canonical destination registry

The identifiers below are durable logical IDs. Kotlin enum names, labels, icons, and composable names may change without changing these IDs.

| Order | Stable ID | User-facing label | Native screen ownership | Current implementation status |
|---:|---|---|---|---|
| 1 | `overview` | Overview | Overview dashboard | Today screen exists; parity review required |
| 2 | `appointments` | Appointments | Appointment list, schedule and booking | Schedule screen exists; align label and behavior |
| 3 | `patients` | Patients | Patient directory and registration | Exists |
| 4 | `dental-chart` | Dental chart | FDI chart entry and patient chart workspace | Chart exists inside patient workspace; top-level entry absent |
| 5 | `treatment-plans` | Treatment plans | Treatment plan list, details and workflow | Patient workspace actions exist; top-level destination absent |
| 6 | `clinical-records` | Clinical records | Clinical notes and patient records | Patient workspace notes exist; top-level destination absent |
| 7 | `billing` | Billing | Invoices, payments and dues | Exists |
| 8 | `laboratory` | Laboratory | Lab cases and status workflow | Exists inside combined Labs & Stock screen |
| 9 | `inventory` | Inventory | Inventory items and stock workflow | Exists inside combined Labs & Stock screen |
| 10 | `reports` | Reports | Operational and financial reports | Exists inside combined Reports & Settings screen |
| 11 | `team` | Team | Staff, invitations and membership | No equivalent top-level screen verified |
| 12 | `settings` | Settings | Practice, branch and app settings | Exists inside combined Reports & Settings screen |

## Navigation behavior

1. The registry order above is the canonical product order on both compact bottom navigation and expanded navigation rail. Responsive layouts may choose which destinations are visible at once, but must not silently change their logical order.
2. A destination is selected by stable ID, not by display label or list index.
3. Opening a destination from the main navigation closes the patient workspace, matching the current `selectModule` behavior.
4. Opening a patient workspace retains the originating destination so Back returns to the correct context. Back from a patient workspace closes that workspace; Back at the root does not silently sign out.
5. Search, Help, active-visit dialogs and other transient overlays do not become main destinations.
6. Deep links and notifications must resolve through the same destination registry and must validate patient/branch access before opening records.
7. Unknown or retired IDs must fail safely to Overview and must not create a new clinic or alter stored records.

## Visibility and authorization

- Navigation visibility must eventually be derived from verified clinic membership capabilities returned by the authoritative backend.
- Client-side role selection is not authorization. Hiding a menu item is not a security boundary.
- Do not map Android `OWNER` to database `admin` implicitly. Maintain an explicit reviewed role/capability mapping.
- Until shared Supabase identity and membership are implemented and tested, do not claim Android role visibility is equivalent to Web/PWA.
- Do not add guessed role restrictions to this contract. Define capability requirements alongside each real workflow and enforce them server-side.

## Implementation constraints

- Keep existing Firestore collections and documents untouched.
- Do not equate Firebase UIDs with Supabase Auth UUIDs.
- Do not add Google Sign-In.
- Do not introduce dual writes or bulk migration in navigation work.
- Keep the existing native patient workspace components reusable; split combined destinations only when each new screen has real workflow behavior.
- Keep `minSdk = 24`; avoid new dependencies unless the need and compatibility are reviewed.

## Acceptance criteria

- All twelve stable IDs are represented in a single tested registry before the menu is expanded.
- Labels, order and route ownership match this document.
- Compact and expanded navigation select the same destination.
- Patient-workspace entry and Back behavior are covered by tests.
- No placeholder destination is presented as complete.
- CI passes; API 24 and larger-screen navigation are manually validated before release.
- PR #8 remains draft and unmerged until explicit approval.
