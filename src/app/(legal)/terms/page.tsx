import Link from "next/link";
import LegalPage from "@/components/legal-page";

export const metadata = { title: "Terms of Service", description: "The rules for using Rhythm." };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <section>
        <h2>1. Using Rhythm</h2>
        <p>Rhythm is a music streaming web app. By creating an account or using Rhythm you agree to these terms. You must be old enough to form a binding contract where you live, and you are responsible for keeping your login secure and for everything done with your account.</p>
      </section>
      <section>
        <h2>2. Your content</h2>
        <p>You may create playlists, edit your profile and (where the app allows it) share links. You keep ownership of what you add, and you give Rhythm permission to store and show it as the app is designed to work. Don&apos;t add content that is unlawful, infringes someone else&apos;s rights, or harasses others. We may remove content or suspend accounts that break these terms.</p>
      </section>
      <section>
        <h2>3. Music and licensing</h2>
        <p>Songs, lyrics and artwork on Rhythm belong to their owners and are provided for personal, non-commercial listening inside the app. You may not download, copy, record, redistribute or scrape them. Some songs are available to Premium members only.</p>
      </section>
      <section>
        <h2>4. Premium subscriptions</h2>
        <ul>
          <li>Premium is a paid subscription: Individual (one account) or Family (the owner plus up to three people the owner invites). Prices are shown before you pay.</li>
          <li>Subscriptions renew automatically each month or year until you cancel. You can cancel at any time from <b>Profile → Premium → Cancel subscription</b>; you keep Premium until the end of the period you already paid for.</li>
          <li>Payments are processed by Stripe. Rhythm never sees or stores your full card number.</li>
          <li>If a payment fails, we give a short grace period before Premium stops. Switching plans is prorated by Stripe on your next invoice.</li>
          <li>A Family owner can remove members; members lose Premium from that plan when removed or when the plan ends.</li>
          <li>Refunds are covered by the <Link href="/refund">Refund Policy</Link>.</li>
        </ul>
      </section>
      <section>
        <h2>5. AI features</h2>
        <p>Some features (smart search, mood tags, mood queues, AI playlists, lyrics translation, &quot;About this song&quot;) use an external AI provider. Results are generated automatically and may be wrong or unsuitable; treat them as suggestions. See the <Link href="/privacy">Privacy Policy</Link> for what is sent to the provider.</p>
      </section>
      <section>
        <h2>6. Availability and changes</h2>
        <p>Rhythm is provided &quot;as is&quot;. We try to keep it running but don&apos;t promise it will be uninterrupted or error-free, and we may change or remove features. To the extent the law allows, Rhythm is not liable for indirect or consequential losses. We may update these terms; continuing to use Rhythm after a change means you accept the new terms.</p>
      </section>
      <section>
        <h2>7. Ending your account</h2>
        <p>You can stop using Rhythm at any time. We may suspend or close accounts that abuse the service or break these terms. Closing an account removes it as described in the <Link href="/privacy">Privacy Policy</Link>; an active subscription must be canceled first, as closing an account does not by itself stop billing.</p>
      </section>
    </LegalPage>
  );
}
