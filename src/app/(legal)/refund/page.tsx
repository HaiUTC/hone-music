import LegalPage from "@/components/legal-page";

export const metadata = { title: "Refund Policy", description: "How cancellations and refunds work for Rhythm Premium." };

export default function RefundPage() {
  return (
    <LegalPage title="Refund Policy">
      <section>
        <h2>Cancel any time</h2>
        <p>You can cancel Premium whenever you like from <b>Profile → Premium → Cancel subscription</b>. Cancelling stops the next renewal; you keep Premium until the end of the period you have already paid for. There is no cancellation fee and no free trial to forget about.</p>
      </section>
      <section>
        <h2>Refunds</h2>
        <ul>
          <li>Because Premium is available from the moment you pay, we don&apos;t give refunds or credit for unused time on a period that has already started.</li>
          <li>If you were charged by mistake (for example twice for the same period, or after you cancelled in time), contact us within 14 days and we will refund the incorrect charge.</li>
          <li>Where the law of your country gives you a statutory right to a refund or withdrawal, that right is not affected by this policy.</li>
        </ul>
      </section>
      <section>
        <h2>Changing plans</h2>
        <p>When you switch between Individual and Family, or between monthly and yearly, the price difference is prorated by Stripe and shown on your next invoice.</p>
      </section>
      <section>
        <h2>Failed payments</h2>
        <p>If a renewal payment fails, update your card in <b>Profile → Premium → Payment methods and billing</b>. Premium continues for a short grace period while Stripe retries; if it still fails, Premium ends and you can subscribe again at any time.</p>
      </section>
      <section>
        <h2>How refunds are paid</h2>
        <p>Approved refunds go back to the original payment method through Stripe and usually appear within 5–10 business days, depending on your bank.</p>
      </section>
    </LegalPage>
  );
}
