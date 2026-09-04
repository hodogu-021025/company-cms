package com.company.cms.common.util;

public final class IpMaskingUtil {

    private IpMaskingUtil() {
    }

    public static String mask(String ip) {
        if (ip == null) {
            return null;
        }
        if (ip.contains(".")) {
            String[] parts = ip.split("\\.");
            if (parts.length == 4) {
                return parts[0] + "." + parts[1] + "." + parts[2] + ".0";
            }
            return ip;
        }
        if (ip.contains(":")) {
            String[] parts = ip.split(":");
            int keep = Math.min(4, parts.length);
            StringBuilder masked = new StringBuilder();
            for (int i = 0; i < keep; i++) {
                masked.append(parts[i]).append(":");
            }
            masked.append("0000");
            return masked.toString();
        }
        return ip;
    }
}
