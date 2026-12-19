package app.vercel.paisatrace_ai.merchant;

/** Only open the Mumbai merchant page or an invitation created by Operations. */
final class MerchantLink {
    private static final String HOME = "https://paisatrace-ai-mumbai.vercel.app/merchant";
    private static final String INVITE = HOME + "#pair=";

    private MerchantLink() {}

    static boolean isMerchant(String url) {
        return HOME.equals(url) || (url != null && url.startsWith(INVITE)
                && url.substring(INVITE.length()).matches("[a-f0-9]{64}"));
    }

    static String destination(String url) {
        return isMerchant(url) ? url : HOME;
    }
}
