export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <a href="/">Back to SoulBridge</a>
      <h1>Privacy Policy</h1>
      <p className="muted">Last updated: May 28, 2026</p>

      <section className="panel">
        <h2>Overview</h2>
        <p>
          SoulBridge is a web application that helps users convert playlists between Spotify and
          YouTube. This Privacy Policy explains what information SoulBridge collects, how it is
          used, and how users can request deletion of their data.
        </p>
      </section>

      <section className="panel">
        <h2>Information we collect</h2>
        <p>When you connect your Google/YouTube account, SoulBridge may access:</p>
        <ul>
          <li>Your Google account identifier, display name, email address, and profile picture.</li>
          <li>Your YouTube playlists and playlist items that you choose to convert.</li>
          <li>Permission to create playlists and add videos to playlists on your behalf.</li>
        </ul>
        <p>When you connect Spotify, SoulBridge may access:</p>
        <ul>
          <li>Your Spotify account identifier, display name, email address, and profile image.</li>
          <li>Your Spotify playlists and tracks that you choose to convert.</li>
          <li>Permission to create playlists and add tracks to playlists on your behalf.</li>
        </ul>
        <p>
          SoulBridge also stores conversion history, match candidates, selected matches, conversion
          status, and basic operational logs needed to run the service.
        </p>
      </section>

      <section className="panel">
        <h2>How we use information</h2>
        <p>SoulBridge uses connected account data only to:</p>
        <ul>
          <li>Show your playlists inside SoulBridge.</li>
          <li>Match songs or videos between Spotify and YouTube.</li>
          <li>Create destination playlists after you confirm a conversion.</li>
          <li>Show conversion progress, review results, and conversion history.</li>
          <li>Maintain security, prevent abuse, and troubleshoot the application.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>Google API Services disclosure</h2>
        <p>
          SoulBridge&apos;s use and transfer of information received from Google APIs to any other
          app will adhere to the{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
        <p>
          SoulBridge does not sell Google user data, does not use Google user data for advertising,
          and does not use Google user data to train generalized artificial intelligence or machine
          learning models.
        </p>
        <p>
          Google user data is used only to provide user-facing playlist conversion features:
          reading selected YouTube playlists, matching playlist items with Spotify tracks, and
          creating or updating destination playlists when you request it.
        </p>
      </section>

      <section className="panel">
        <h2>OAuth tokens and security</h2>
        <p>
          SoulBridge never asks for your Google, YouTube, or Spotify password. Authentication is
          handled through OAuth. Access and refresh tokens are encrypted before storage and are used
          only to perform actions that you authorize in the application.
        </p>
        <p>
          SoulBridge does not expose OAuth tokens in API responses, client-side code, logs, or public
          pages.
        </p>
      </section>

      <section className="panel">
        <h2>Sharing information</h2>
        <p>
          SoulBridge does not sell personal information. Data is shared only with the platform APIs
          required to provide the playlist conversion feature, such as Google/YouTube APIs and
          Spotify APIs, or when required by law.
        </p>
      </section>

      <section className="panel">
        <h2>Data retention and deletion</h2>
        <p>
          SoulBridge keeps connected account records, encrypted OAuth tokens, playlist conversion
          history, and match data for as long as needed to provide the service. You may request data
          deletion or account disconnection at any time by contacting:
        </p>
        <p>
          <a href="mailto:davigwerneck@gmail.com">davigwerneck@gmail.com</a>
        </p>
        <p>
          You can also revoke Google access from your Google Account permissions page and revoke
          Spotify access from your Spotify account settings.
        </p>
        <p>
          After a deletion request is received, SoulBridge will delete connected account records,
          encrypted OAuth tokens, and stored conversion history associated with the requesting user
          unless retention is required for security, abuse prevention, or legal reasons.
        </p>
      </section>

      <section className="panel">
        <h2>Children&apos;s privacy</h2>
        <p>
          SoulBridge is not intended for children under 13. We do not knowingly collect personal
          information from children under 13.
        </p>
      </section>

      <section className="panel">
        <h2>Changes</h2>
        <p>
          We may update this Privacy Policy from time to time. Updates will be posted on this page
          with a new last updated date.
        </p>
      </section>

      <section className="panel">
        <h2>Contact</h2>
        <p>
          For privacy questions or deletion requests, contact{' '}
          <a href="mailto:davigwerneck@gmail.com">davigwerneck@gmail.com</a>.
        </p>
      </section>
    </main>
  );
}
