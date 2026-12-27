package com.pdv2cloud.service.whatsapp;

/** Telefone brasileiro no formato do WhatsApp: só dígitos, com 55 na frente. */
public final class Phones {

    private Phones() {}

    /** Devolve null quando não é um telefone brasileiro com DDD. */
    public static String brazilian(String raw) {
        String d = raw == null ? "" : raw.replaceAll("\\D", "").replaceFirst("^0+", "");
        if (d.length() == 10 || d.length() == 11) {
            d = "55" + d;
        }
        return d.matches("55[1-9]\\d{9,10}") ? d : null;
    }
}
