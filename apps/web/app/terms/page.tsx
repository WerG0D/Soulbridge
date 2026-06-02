export default function TermsPage() {
  return (
    <main className="legal-page">
      <a href="/">Back to SoulBridge</a>
      <h1>Terms of Service</h1>
      <p className="muted">Last updated: May 28, 2026</p>

      <section className="panel">
        <h2>Overview</h2>
        <p>
          SoulBridge is a portfolio web application that helps users convert playlists between
          Spotify and YouTube. By using SoulBridge, you agree to use the service only for playlists
          and accounts that you are authorized to access.
        </p>
      </section>

      <section className="panel">
        <h2>Account connections</h2>
        <p>
          SoulBridge uses OAuth to connect Spotify and Google/YouTube accounts. We never ask for
          your platform passwords. You may disconnect SoulBridge from your Google Account or Spotify
          account at any time using those platforms&apos; account permission settings.
        </p>
      </section>

      <section className="panel">
        <h2>Acceptable use</h2>
        <p>You agree not to use SoulBridge to:</p>
        <ul>
          <li>Access accounts, playlists, or data without permission.</li>
          <li>Abuse platform APIs, quotas, rate limits, or security controls.</li>
          <li>Copy, distribute, or misuse content in violation of third-party rights.</li>
          <li>Interfere with the service or attempt to bypass authentication requirements.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>Third-party services</h2>
        <p>
          SoulBridge depends on Spotify and Google/YouTube APIs. Your use of those platforms remains
          subject to their own terms, policies, availability, and API quota limits.
        </p>
      </section>

      <section className="panel">
        <h2>No guarantee</h2>
        <p>
          Playlist matching is best-effort. SoulBridge may not find every song or may suggest an
          imperfect match. You are responsible for reviewing results before creating destination
          playlists.
        </p>
      </section>

      <section className="panel">
        <h2>Contact</h2>
        <p>
          For questions about these terms, contact{' '}
          <a href="mailto:davigwerneck@gmail.com">davigwerneck@gmail.com</a>.
        </p>
      </section>
    </main>
  );
}
