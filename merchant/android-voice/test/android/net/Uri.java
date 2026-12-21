package android.net;
public abstract class Uri {
    public static Uri parse(String raw) {
        return new Uri() {
            public String toString() {return raw;}
        };
    }
    public abstract String toString();
}
