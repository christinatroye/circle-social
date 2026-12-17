import { inviteMetadata } from "@/lib/invite-page";
import FirstMoonPage, { metadata as publicPage } from "../page";

/** The invite version of First Moon, for people Christina invites personally: the same page with Accept invitation, kept out of search. */
export const metadata = inviteMetadata(publicPage, "first-moon");
export default FirstMoonPage;
