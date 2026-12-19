# Google Maps event venue picker

The event create/edit form now uses Google Maps with Places autocomplete, click-to-select, a draggable keyboard-accessible marker, Roadmap/Satellite controls, current-device-location selection, and an attendance-radius circle. The existing `lat`, `lng`, and `radius` fields and server-side GPS checks are unchanged. No database migration is required. Student attendance maps still use the existing provider.

## Required before merging and deploying

1. Open https://console.cloud.google.com/google/maps-apis/overview and select a Google Cloud project you own. Enable billing for Maps Platform; Google may charge based on usage. Configure budget alerts and appropriate API quotas.
2. Enable **Maps JavaScript API** and **Places API (New)** in that same project.
3. Create a browser API key. Set application restrictions to **Websites (HTTP referrers)** and allow only your deployment domains:
   - `https://project-vr57r.vercel.app/*`
   - `https://sevatrack-jateen-conqueror.vercel.app/*`
   Add your exact custom domain or a specific preview domain only when needed. Do not allow all of `*.vercel.app`.
4. Restrict the key to **Maps JavaScript API** and **Places API (New)**. This is a browser key and will be visible in requests; domain/API restrictions are essential. Do not use a server credential.
5. In Google Maps Platform → Map Management, create a **JavaScript** map ID. Use your own ID, not Google's demo ID.
6. In Vercel → SevaTrack → Settings → Environment Variables, add these as **Config** variables for **Production**:
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: the restricted browser API key.
   - `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`: the JavaScript map ID.
   These public configuration values are compiled into the client. A new build is needed after any change. Do not paste keys in issues or chat.
7. After configuration, merge the Google Maps branch and deploy. For testing a preview first, configure Preview with its own restricted browser key and the exact preview hostname.

## Live verification

- Open Create event at mobile and desktop widths. Search for a venue, select a result, change the radius, drag the marker, and select the map centre using the keyboard. Use Roadmap and Satellite views.
- Save the event and reopen Edit. Confirm that the location and radius are preserved.
- Deny GPS permission: venue search and map selection must still work.
- Simulate a network failure: the picker should show a readable error and retry action.
- Verify Google's attribution remains visible and suggestions work inside the event dialog.
- Real Google Maps rendering/search, keyboard interactions, and billing/key restrictions require the configured Google account. Mock tests cannot validate these services.

If configuration is absent, the form shows a map setup error. New events cannot silently save an invented location. Previously saved event coordinates remain intact when editing.
