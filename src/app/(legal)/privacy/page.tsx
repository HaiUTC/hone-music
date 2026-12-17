import LegalPage from "@/components/legal-page";

export const metadata = { title: "Privacy Policy", description: "What Rhythm collects, why, and who it is shared with." };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><b>Account:</b> your email, display name and profile photo, and your login credentials (handled by our authentication provider; we never see your password).</li>
          <li><b>Your library:</b> playlists, liked songs, followed artists, saved playlists and playlists you share with others.</li>
          <li><b>Listening activity:</b> which songs you play, for how long, whether you finished or skipped them, where you started them (playlist, search, queue…) and when. We also record when you open a shared link and who shared it.</li>
          <li><b>Subscription:</b> your plan, billing period and status, and your Stripe customer ID. Card details are entered on Stripe and never reach Rhythm.</li>
          <li><b>Preferences stored on your device:</b> things like your last position in a song, recent searches and your lyrics-translation language.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <ul>
          <li>To run the app: sign you in, play music, keep your library and your Premium access.</li>
          <li>To personalise: Autoplay, mood queues, Daily Mix, Discover, Release Radar, Blend and your own Wrapped summary are built from your likes and listening.</li>
          <li>To understand how Rhythm is used: <b>Rhythm administrators can see aggregate listening statistics and, for support and safety reasons, an individual account&apos;s listening history.</b> Each time an administrator opens an individual&apos;s history it is written to an audit log.</li>
          <li>To take payment and prevent fraud (via Stripe).</li>
        </ul>
      </section>
      <section>
        <h2>AI providers</h2>
        <p>To power smart search, mood tags, &quot;About this song&quot;, mood queues, AI playlists and lyrics translation we send text to an external AI provider: song titles, artist names and lyrics (to index and translate them), and the text you type into mood or AI-playlist boxes. If you create a song with AI, the description, style and lyrics you type are sent to an AI music provider, which generates the audio; if you make a cover of a song on Rhythm, that song&apos;s audio and lyrics are sent to it too. We keep the finished songs private to your account. We don&apos;t send your email, name or listening history. The provider processes this text to return a result and is bound by its own terms.</p>
      </section>
      <section>
        <h2>Who else handles your data</h2>
        <ul>
          <li><b>Supabase</b> — database and authentication.</li>
          <li><b>Cloudflare</b> — file storage and delivery of audio and images.</li>
          <li><b>Vercel</b> — hosting of the web app.</li>
          <li><b>Stripe</b> — payments and invoices.</li>
          <li><b>Resend</b> — account emails (confirmation, password reset).</li>
          <li>The AI provider described above.</li>
        </ul>
        <p className="mt-2">We don&apos;t sell your personal data. Your display name, photo, public playlists and songs you make public are visible to other signed-in users; your email, listening history and likes are not shown to other users.</p>
      </section>
      <section>
        <h2>Keeping and deleting data</h2>
        <p>We keep your data while your account exists. You can edit your profile and playlists in the app. To close your account and delete the data tied to it, cancel any subscription first and contact us; we will delete the account, its playlists, likes, follows and listening history. Invoices may be retained by Stripe as required for accounting and tax law.</p>
      </section>
      <section>
        <h2>Your choices</h2>
        <p>Depending on where you live you may have the right to access, correct, export or delete your personal data, or to object to some processing. Contact us and we will help. We use only the cookies needed to keep you signed in; we don&apos;t run advertising trackers.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>If this policy changes we will update the date at the top of the page.</p>
      </section>
    </LegalPage>
  );
}
