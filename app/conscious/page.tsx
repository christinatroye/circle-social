import type { Metadata } from "next";
import Image from "next/image";
import { CircleMark } from "@/components/CircleMark";
import { SITE_URL } from "@/lib/email.server";
import portrait from "@/public/events/anil-seth.webp";
import { ApplyForSeat } from "../perfect/ApplyForSeat";
import "../perfect/perfect.css";
import "./conscious.css";

const title = "Conscious, a Circle with Anil Seth";
const description = "Could a machine ever be conscious? Wednesday 20 January, 6pm UK, online.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  openGraph: { title, description, url: "/conscious", siteName: "Circle", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

/** The public page for Conscious: what people land on from a shared link, and where they apply for a seat. */
export default function ConsciousPage() {
  return (
    <main className="event conscious">
      <div className="event-portrait">
        <Image src={portrait} alt="Anil Seth" fill priority sizes="(min-width: 900px) 50vw, 100vw" />
        <CircleMark className="event-mark" />
      </div>
      <article className="event-body">
        <h1 className="event-title">Conscious</h1>
        <p className="event-with">A Circle with Anil Seth</p>

        <div className="event-copy">
          <p>Could a machine ever be conscious? And how would we know?</p>
          <p>Every morning you wake up, and there is a world, and there is a you in it. Nobody can yet fully explain how a brain produces that experience.</p>
          <p>Anil Seth has spent his career on this question. He is a neuroscientist at the University of Sussex, the author of <i>Being You: A New Science of Consciousness</i>, and among the world’s most cited scientists in his field. His view is surprising: what you see is a “controlled hallucination”, your brain’s best guess about what is out there, checked moment by moment against your senses. Your sense of being you is a guess too, and it is rooted in being a living body.</p>
          <p>Today’s AI can talk like us, write like us, and seem to understand us. Does intelligence eventually lead to consciousness, or are they two different things altogether?</p>
          <p>As machines become more intelligent, we are confronted with a question we haven’t yet answered about ourselves: what does it mean to be conscious?</p>
        </div>

        <p className="event-when event-when-end">Wednesday 20 January · 6pm UK</p>
        <p className="event-opens">Anil opens, then the room joins in. You’re welcome to speak, or simply listen.</p>
        <p className="event-facts">Small group. Invite only. Online. Not recorded.</p>
        <ApplyForSeat event="conscious" className="conscious-apply" />
      </article>
    </main>
  );
}
