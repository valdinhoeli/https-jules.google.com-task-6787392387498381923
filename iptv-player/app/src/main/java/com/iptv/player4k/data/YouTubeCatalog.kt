package com.iptv.player4k.data

/**
 * Catálogo de canais do YouTube que fazem transmissões ao vivo, por categoria, para escolher em
 * Ajustes → Canais do YouTube. Todos conferidos: transmitem ao vivo e permitem exibição dentro de
 * apps (canais que bloqueiam o player incorporado ficaram de fora). [allDay] = transmissão 24 h.
 */
object YouTubeCatalog {
    enum class Category(val key: String, val label: String) {
        NEWS("news", "Notícias"),
        WORLD("world", "Notícias do mundo"),
        ECONOMY("economy", "Economia"),
        TRAVEL("travel", "Viagem e natureza"),
        CULTURE("culture", "Cultura e música"),
        KNOWLEDGE("knowledge", "Conhecimento e ciência");

        /** grupo nos canais ao vivo */
        val group: String get() = "${YouTube.GROUP} · $label"

        companion object {
            fun of(key: String?): Category? = entries.firstOrNull { it.key == key }
        }
    }

    class Item(
        val name: String,
        val channelId: String,
        val category: Category,
        /** idioma quando não é português ("inglês", "espanhol", "francês"); null = português */
        val language: String? = null,
        val allDay: Boolean = false,
    ) {
        val url: String get() = "https://www.youtube.com/channel/$channelId/live"
        fun toEntry() = YouTube.Entry(name, url, null, category.key)
    }

    private const val EN = "inglês"
    private const val ES = "espanhol"
    private const val FR = "francês"

    val ITEMS: List<Item> = listOf(
        // ---- Notícias (Brasil e português) ----
        Item("CNN Brasil", "UCvdwhh_fDyWccR42-rReZLw", Category.NEWS, allDay = true),
        Item("Jovem Pan News", "UCP391YRAjSOdM_bwievgaZA", Category.NEWS, allDay = true),
        Item("Record News", "UCuiLR4p6wQ3xLEm15pEn1Xw", Category.NEWS, allDay = true),
        Item("SBT News", "UC376n347Ob5Lwzq2WGzF1AA", Category.NEWS, allDay = true),
        Item("BandNews TV", "UCoa-D_VfMkFrCYodrOC9-mA", Category.NEWS),
        Item("CanalGov", "UCjaWLFTNqLkq3ZY2BJ4NYRg", Category.NEWS, allDay = true),
        Item("TV Brasil", "UCSv9d0kQegylHWpP83jWSQg", Category.NEWS),
        Item("Jornalismo TV Cultura", "UCXdXYG8dUmEv6jhEji_lSHg", Category.NEWS),
        Item("TV Senado", "UCLgti7NuK0RuW9wty-fxPjQ", Category.NEWS),
        Item("Câmara dos Deputados", "UC-ZkSRh-7UEuwXJQ9UMCFJA", Category.NEWS),
        Item("Euronews em Português", "UCUmEPYxmnyQDeRUcFkslmQw", Category.NEWS, allDay = true),
        Item("UOL", "UCVFbXI6Gu8U2f9Gjtxw4A-Q", Category.NEWS),
        Item("Poder360", "UCFCiSRbCVwQ_BQaDQBYxN_A", Category.NEWS),
        Item("MyNews", "UCUM4-KGZEXC2pk6zRDL9jMQ", Category.NEWS),
        Item("BBC News Brasil", "UCthbIFAxbXTTQEC7EcQvP1Q", Category.NEWS),
        Item("DW Brasil", "UCkJ8uPxz6UvoI6ihgQJZnww", Category.NEWS),
        Item("Rádio BandNews FM", "UCWijW6tW0iI5ghsAbWDFtTg", Category.NEWS),
        Item("TV Brasil Central", "UCTRp0APA50MmSh9U03MDXSA", Category.NEWS),
        Item("CNN Portugal", "UCbiirstEB3KnKhm7i91dKYg", Category.NEWS),
        Item("RTP Notícias", "UCIM-wfyv9hg2oEiA81mQc2A", Category.NEWS),

        // ---- Notícias do mundo ----
        Item("Al Jazeera English", "UCNye-wNBqNL5ZzHSJj3l8Bg", Category.WORLD, EN, true),
        Item("DW News", "UCknLrEdhRCp1aegoMqRaCZg", Category.WORLD, EN, true),
        Item("France 24 English", "UCQfwfsi5VrQ8yKZ-UWmAEFg", Category.WORLD, EN, true),
        Item("France 24", "UCCCPCZNChQdGa9EkATeye4g", Category.WORLD, FR, true),
        Item("France 24 Español", "UCUdOoVWuWmgo1wByzcsyKDQ", Category.WORLD, ES, true),
        Item("Sky News", "UCoMdktPbSTixAyNGwb-UYkQ", Category.WORLD, EN, true),
        Item("euronews", "UCSrZ3UV4jOidv8ppoVuvW9Q", Category.WORLD, EN, true),
        Item("NBC News", "UCeY0bbntWzzVIaj2z3QigXg", Category.WORLD, EN, true),
        Item("ABC News", "UCBi2mrWuNuyYy4gbM6fU18Q", Category.WORLD, EN, true),
        Item("CBS News", "UC8p1vwvWtl6T73JiExfWs1g", Category.WORLD, EN, true),
        Item("LiveNOW from FOX", "UCJg9wBPyKMNA5sRDnvzmkdg", Category.WORLD, EN, true),
        Item("Bloomberg Television", "UCIALMKvObZNtJ6AmdCLP7Lg", Category.ECONOMY, EN, true),
        Item("TRT World", "UC7fWeaHhqgM4Ry-RMpM2YYw", Category.WORLD, EN, true),
        Item("WION", "UC_gUM8rL-Lrg6O3adPW9K1g", Category.WORLD, EN, true),
        Item("Africanews", "UC1_E8NeF5QHY2dtdLRBCCLA", Category.WORLD, EN, true),
        Item("ABC News Australia", "UCVgO39Bk5sMo66-6o6Spn6Q", Category.WORLD, EN, true),
        Item("GB News", "UC0vn8ISa4LKMunLbzaXLnOQ", Category.WORLD, EN, true),
        Item("TVP World", "UCBjUPsHj7bXt24SUWNoZ0zA", Category.WORLD, EN, true),
        Item("CGTN", "UCgrNz-aDmcr2uuto8_DL2jg", Category.WORLD, EN, true),
        Item("India Today", "UCYPvAwZP8pZhSMW8qs7cVCw", Category.WORLD, EN, true),
        Item("DW Español", "UCT4Jg8h03dD0iN3Pb5L0PMA", Category.WORLD, ES, true),
        Item("RTVE Noticias", "UC7QZIf0dta-XPXsp9Hv4dTw", Category.WORLD, ES, true),
        Item("Milenio", "UCFxHplbcoJK9m70c4VyTIxg", Category.WORLD, ES, true),
        Item("N+ (NMás)", "UCUsm-fannqOY02PNN67C0KA", Category.WORLD, ES, true),

        // ---- Economia ----
        Item("Times Brasil", "UC2vs-PnhPNxACC5wti_KMTg", Category.ECONOMY),
        Item("InfoMoney", "UCxm0tptjIc76-i26EKQ9NpA", Category.ECONOMY),
        Item("Valor Econômico", "UC48mLXk1ASg1EQbaS3MheWQ", Category.ECONOMY),
        Item("Exame", "UCauE-yGwb8bJ55BswgrGxAg", Category.ECONOMY),
        Item("BTG Pactual", "UCE5Uu3nZlVbTur6xwhdoKhg", Category.ECONOMY),
        Item("Valor Investe", "UC4y-ALozdhd1wp0tr51XLkg", Category.ECONOMY),
        Item("InvestNews BR", "UCo0jMsIPccAXghE_FCWIdNg", Category.ECONOMY),
        Item("Eu Quero Investir", "UCK81Fr8TPbdsnpE_dImEPVg", Category.ECONOMY),
        Item("Yahoo Finance", "UCEAZeUIeJs0IjQiqTCdVSIg", Category.ECONOMY, EN, true),
        Item("CNBC", "UCvJJ_dzjViJCoLf5uKUTwoA", Category.ECONOMY, EN, true),
        Item("CNBC Television", "UCrp_UI8XtuYfpiqluWLD7Lw", Category.ECONOMY, EN),
        Item("Schwab Network", "UCqoSrYgusd8ZddtMoWhjHYA", Category.ECONOMY, EN, true),
        Item("Fox Business", "UCCXoCcu9Rp7NPbTzIvogpZg", Category.ECONOMY, EN),
        Item("Reuters", "UChqUTb7kYRX8-EiaN3XFrSQ", Category.ECONOMY, EN),
        Item("Financial Times", "UCoUxsWakJucWg46KW5RsvPw", Category.ECONOMY, EN),

        // ---- Viagem e natureza (câmeras ao vivo pelo mundo) ----
        Item("Explore Live Nature Cams", "UC-2KSeUU5SMCX6XLRD-AEvw", Category.TRAVEL, EN, true),
        Item("EarthCam", "UC6qrG3W8SMK0jior2olka3g", Category.TRAVEL, EN, true),
        Item("afarTV (paisagens em 4K)", "UCaG0IHN1RMOZ4-U3wDXAkwA", Category.TRAVEL, EN, true),
        Item("WildEarth (safári ao vivo)", "UCV6HJBZD_hZcIX9JVJ3dCXQ", Category.TRAVEL, EN, true),
        Item("Virtual Railfan (trens)", "UCOIkT9bq-1N2BvrsBjhNlag", Category.TRAVEL, EN, true),
        Item("Webcamtaxi", "UC1tBnbs03VJ34oLD8cmJSVw", Category.TRAVEL, EN, true),
        Item("Cornell Lab Bird Cams (aves)", "UCZXZQxS3d6NpR-eH_gdDwYA", Category.TRAVEL, EN, true),
        Item("HDOnTap", "UChWsVUHonYCSfYt1gH24_tg", Category.TRAVEL, EN),
        Item("Travelxp", "UCuOEJKsxQkkfj_NRUT8rX-g", Category.TRAVEL, EN),

        // ---- Cultura e música ----
        Item("TV Cultura", "UCjOJvvYe6tyEHY21OD33h8A", Category.CULTURE),
        Item("Rede Minas", "UCXV8LznurdAhfXk660O27uA", Category.CULTURE),
        Item("Canal Curta!", "UCBRdS1wZpN3TXGWF9YTl84Q", Category.CULTURE),
        Item("ARTE", "UCwI-JbGNsojunnHbFAc0M4Q", Category.CULTURE, FR),
        Item("ARTE Concert", "UC-smeLB9AnOTeypr1YyjJ3A", Category.CULTURE, FR),
        Item("Lofi Girl", "UCSJ4gkVC6NrvII8umztf0Ow", Category.CULTURE, EN, true),
        Item("Chillhop Music", "UCOxqgCwgOqC2lMqC5PYz_Dg", Category.CULTURE, EN, true),
        Item("Coffee Shop Vibes (jazz)", "UCJIOFQLGwB3GH9K9waxwynQ", Category.CULTURE, EN, true),
        Item("Cafe Music BGM (jazz)", "UCJhjE7wbdYAae1G25m0tHAA", Category.CULTURE, EN, true),
        Item("HALIDONMUSIC (clássica)", "UCyOfqgtsQaM3S-VZnsYnHjQ", Category.CULTURE, EN),

        // ---- Conhecimento e ciência ----
        Item("NASA", "UCLA_DiR1FfKNvjuUpBHmylQ", Category.KNOWLEDGE, EN, true),
        Item("National Geographic", "UCpVm7bg6pXKo1Pr6k5kxG9A", Category.KNOWLEDGE, EN, true),
        Item("Sen (Terra vista do espaço)", "UCkvW_7kp9LJrztmgA4q4bJQ", Category.KNOWLEDGE, EN, true),
        Item("NASASpaceflight", "UCSUu1lih2RifWkKtDOJdsBA", Category.KNOWLEDGE, EN, true),
        Item("Starbase ao vivo (foguetes)", "UCFwMITSkc1Fms6PoJoh1OUQ", Category.KNOWLEDGE, EN, true),
        Item("SpaceX", "UCtI0Hodo5o5dUb67FeUjDeA", Category.KNOWLEDGE, EN),
        Item("NASA JPL", "UCryGec9PdUCLjpJW2mgCuLw", Category.KNOWLEDGE, EN),
        Item("Agência Espacial Europeia (ESA)", "UCIBaDdAbGlFDeS33shmlD0A", Category.KNOWLEDGE, EN),
        Item("VideoFromSpace", "UCVTomc35agH1SM6kCKzwW_g", Category.KNOWLEDGE, EN),
        Item("Smithsonian", "UCYm9MWccmz9n2yyMx9vRrXg", Category.KNOWLEDGE, EN),
        Item("TV USP", "UCzPQYZU1xQchM_MmcKaPU7w", Category.KNOWLEDGE),
        Item("UNIVESP", "UCBL2tfrwhEhX52Dze_aO3zA", Category.KNOWLEDGE),
    )

    private val byUrl: Map<String, Item> by lazy { ITEMS.associateBy { it.url } }

    fun item(url: String): Item? = byUrl[url]

    fun of(category: Category): List<Item> = ITEMS.filter { it.category == category }

    /** Categoria do canal salvo: a escolhida ao adicionar ou a do catálogo. */
    fun categoryOf(e: YouTube.Entry): Category? = Category.of(e.category) ?: byUrl[e.url]?.category
}
