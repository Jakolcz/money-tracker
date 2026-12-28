package dev.kolacek.moneytracker;

/** Rules for the texts that users type. */
public final class UserText {

    /** Only characters that show nothing: also non-breaking and zero-width spaces, unlike {@link String#isBlank()}. */
    private static final String BLANK = "[\\p{IsWhite_Space}\\p{Cc}\\p{Cf}]*";

    public static final String NOT_BLANK = "(?s)(?!" + BLANK + "\\z).*";

    /** Postgres cannot store this character. */
    public static final String NO_NUL = "[^\\x00]*";

    private UserText() {}

    public static String blankToNull(String text) {
        return text == null || text.matches(BLANK) ? null : text;
    }
}
