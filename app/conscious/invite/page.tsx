import { inviteMetadata } from "@/lib/invite-page";
import ConsciousPage, { metadata as publicPage } from "../page";

/** The invite version of Conscious, for people Christina invites personally: the same page with Accept invitation, kept out of search. */
export const metadata = inviteMetadata(publicPage, "conscious");
export default ConsciousPage;
