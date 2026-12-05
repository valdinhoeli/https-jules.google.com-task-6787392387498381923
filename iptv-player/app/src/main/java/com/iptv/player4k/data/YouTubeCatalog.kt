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
        KNOWLEDGE("knowledge", "Conhecimento e ciência"),
        SPORTS("sports", "Esportes"),
        KIDS("kids", "Infantil"),
        FAITH("faith", "Fé e religião");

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

        Item("Revista Oeste", "UCBQAI1ZhurW3nbtJR-gBBZg", Category.NEWS),
        Item("Metrópoles", "UC9mdw2mmn49ZuqGOpSri7Fw", Category.NEWS),
        Item("Rádio Bandeirantes", "UCF453hXTROcm9CfCERYUjtQ", Category.NEWS),
        Item("Rádio Tupi", "UCkkqXUQYUT0pC8RjZpfTZCQ", Category.NEWS, allDay = true),
        Item("Rádio Gaúcha", "UCRC3upGcj_decdPi7JXT7Bg", Category.NEWS, allDay = true),
        Item("TV Brasil Internacional", "UCDqQY7P_5eVPR1JctquwpPQ", Category.NEWS, allDay = true),
        Item("TV Justiça (STF)", "UCsW4QSB1USsu9ouuFUWe4Iw", Category.NEWS, allDay = true),
        Item("Rádio e TV Justiça", "UC0qlZ5jxxueKNzUERcrllNw", Category.NEWS),
        Item("ICL Notícias", "UCTnRtQ9IkBGmCKcLB31BcyA", Category.NEWS),
        Item("Estadão", "UCrtOL8bJsh-csozGS2aV77Q", Category.NEWS),
        Item("Folha de S.Paulo", "UCmYuiV9wAR3i8p19Ygc7izg", Category.NEWS),
        Item("CartaCapital", "UCDGz2exMIsPQ4k9VrsuhKTA", Category.NEWS),
        Item("Brasil de Fato", "UCOnuheHbS2DgZiAZFL0-Sbg", Category.NEWS),
        Item("Jornal da Record", "UCmpHPgeCBgvk_fDXZQKsnAA", Category.NEWS),
        Item("RedeTV!", "UCd7VVhgnd2eCv9JEghvR_1w", Category.NEWS),
        Item("TV Gazeta", "UCwQ6N3gJGWFG8bXgaxkedIw", Category.NEWS),
        Item("TV Assembleia de Minas", "UCLyH0n2yMR9mmkYvXkwJTTw", Category.NEWS),
        Item("TV Assembleia do ES (TV Ales)", "UCWooZZntqkVthzzjdHq0VRg", Category.NEWS),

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

        Item("CNN Brasil Money", "UCqfm5IQhpMlfeAWMmVL_uNg", Category.ECONOMY, allDay = true),
        Item("Canal Rural (agro)", "UCPumJ2ayrr-JDsA9JDCUDDQ", Category.ECONOMY, allDay = true),
        Item("Canal Terraviva (agro)", "UCg7OGZm5onXJ-RDeGW6c7YQ", Category.ECONOMY, allDay = true),
        Item("Genial Investimentos", "UCYSOMA4Yx1CJvrdI8epLfnA", Category.ECONOMY),
        Item("Money Times", "UComAl6MjIyRzDhMuXXQExKw", Category.ECONOMY),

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

        // câmeras ao vivo no Brasil
        Item("Bombinhas SC ao vivo (CLIMA BC)", "UCi1vQx48j_nfrMg6XH5PItQ", Category.TRAVEL, allDay = true),
        Item("Balneário Camboriú ao vivo (ConexãoDC)", "UC37R9R29MAwvrOBafYoBtow", Category.TRAVEL, allDay = true),
        Item("Copacabana ao vivo (Homes in Rio)", "UChWGYkK0I8U83C0FxAxWy4w", Category.TRAVEL, allDay = true),
        Item("Barra da Lagoa, Florianópolis", "UCt5YT3gOz4HXJcPTC_tce-A", Category.TRAVEL, allDay = true),
        Item("Santos ao vivo (Olhar 013)", "UCHhtdcqzwyPYY0qBlEPh0QQ", Category.TRAVEL),
        Item("Santos ao vivo (Janelas TV)", "UCCb0OI6AxzN9mblghGGDfJA", Category.TRAVEL, allDay = true),
        Item("Navios no Porto de Santos (Praticagem SP)", "UC-5CVLXN0tBhGsqv-DMcHuw", Category.TRAVEL, allDay = true),
        Item("Ubatuba ao vivo", "UC-RChd2dYsOMOPOJxbWPB3g", Category.TRAVEL, allDay = true),
        Item("Guaratuba ao vivo", "UCRS3VpOYLusVv9pkLNVCWGQ", Category.TRAVEL, allDay = true),
        Item("Praias de Pernambuco (Tartadrone)", "UCeo1c8wZUrwt4L7E1Q9yxdQ", Category.TRAVEL),
        Item("Ondas ao vivo (Surfistafotografo)", "UCGJaqUeVWMrxawXUhCK2wPw", Category.TRAVEL),
        Item("Câmeras ao vivo do RS", "UCqI8nU3-dstxAS3YCXhKuPg", Category.TRAVEL, allDay = true),
        Item("Serra catarinense (Vejaomar)", "UCkeTESRiAY8OcsgvNTKQU0Q", Category.TRAVEL, allDay = true),
        Item("Vale do Taquari ao vivo (Projeto Vale Vivo)", "UCVT44GDQePOsKk-EZKeO1DQ", Category.TRAVEL),
        Item("Cidades ao vivo (BR-364)", "UCak21Edmz9LDZ_3-bl3TNyA", Category.TRAVEL, allDay = true),
        Item("Itanet câmera ao vivo (ES)", "UCVhawzN1JK79hi-bDq9nrtA", Category.TRAVEL, allDay = true),
        Item("Aeroporto de Guarulhos (Aviação Guarulhos)", "UCQiSOMDdB7Qz3J-OZWcgfGQ", Category.TRAVEL, allDay = true),
        Item("Aeroporto de Guarulhos (SBGR Live)", "UCNZCKDhAVtbh7sddChTxI7w", Category.TRAVEL, allDay = true),
        Item("Aeroporto de Porto Alegre", "UCFGIPvN1dMn4Bdo8B8WWPDw", Category.TRAVEL, allDay = true),
        Item("Aeroporto de Navegantes", "UCxWj8IIkDNry-2e8lDRHC-w", Category.TRAVEL, allDay = true),
        Item("Trens ao vivo (Trains Live Brasil)", "UClvnUy2FNZIKAUTf6aA1IFA", Category.TRAVEL, allDay = true),
        Item("Trens ao vivo (Train Cam Brasil)", "UC2LL1Rrh9mXbaII5mT-nN0g", Category.TRAVEL, allDay = true),
        Item("Trens ao vivo (Train Cam Brasil 2)", "UCNSj2_QI2W0oZUgsJ1TEV-w", Category.TRAVEL),
        Item("Trens ao vivo (RailCam Brasil)", "UCT_8WtjN20pye20BZ6LdkMQ", Category.TRAVEL, allDay = true),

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

        Item("Sua Música", "UCWh6Rqp-mO38iPJbAVNflvQ", Category.CULTURE, allDay = true),
        Item("Lo-Fi Brasil (bossa nova)", "UCg8baWqfHiNZZLRQM5zF5Ag", Category.CULTURE, allDay = true),
        Item("MPB ao vivo", "UCLpm7JVvVsdqXh1l_heAaAQ", Category.CULTURE, allDay = true),
        Item("Sertanejo clássico (Vozes da Roça)", "UCMCniF6Vu8uouKhUhbpl4mw", Category.CULTURE, allDay = true),
        Item("Rádio Modão (Versos e Viola)", "UC630jNJm9VhPqAGocMCgslA", Category.CULTURE, allDay = true),
        Item("Piseiro e forró (Forró Pesadão)", "UC3TIcVtXKXzPT-ZGNQJZ0eQ", Category.CULTURE, allDay = true),
        Item("Forró pé de serra (Encantos do Nordeste)", "UCcr-6f6DtWoS8Sf77vdWVkQ", Category.CULTURE, allDay = true),
        Item("Pagode (Leleco)", "UCIbM7_vOcqn4ApWtQlKrOSA", Category.CULTURE),
        Item("Ritmos do Brasil", "UC-Y3ELG72lJeIBdcTqmAuOA", Category.CULTURE, allDay = true),
        Item("98 FM Natal", "UCssyLHMWta_hSgMKYvLGbkQ", Category.CULTURE),
        Item("Transamérica", "UCn632kGZLkNFi8-R46BKtJA", Category.CULTURE),
        Item("Novabrasil FM", "UCxa5ie2ZUrfJ0AtIZ7bMpWA", Category.CULTURE),
        Item("Multishow", "UC11JFCoslUUMTuAsUPH8RdQ", Category.CULTURE),
        Item("SescTV", "UCVfUt709AYXDv_ylpkXu8kg", Category.CULTURE),
        Item("TVE Bahia", "UC3croy4Mmkr_CpssQihMytw", Category.CULTURE),
        Item("DiaTV (entretenimento)", "UCKnMcgDLxDeq9HqUgLhtYbQ", Category.CULTURE, allDay = true),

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
        Item("Manual do Mundo", "UCKHhA5hN2UohhFDfNXB_cvQ", Category.KNOWLEDGE),
        Item("SpaceToday (lançamentos de foguetes)", "UC_Fk7hHbl7vv_7K8tYqJd5A", Category.KNOWLEDGE),
        Item("Astrosul (céu ao vivo)", "UCdI89aP_YBiOLfF6miiy0MQ", Category.KNOWLEDGE),
        Item("Observatório Nacional", "UC54u-iL7FNfdSuxGF5YTGHA", Category.KNOWLEDGE),
        Item("Fiocruz", "UC-6oPovE4wD_dR-Lw-WOadA", Category.KNOWLEDGE),
        Item("Embrapa", "UCW0ZdZjp_1NjVi7FQeuvOZw", Category.KNOWLEDGE),
        Item("Descomplica", "UCT0JugAtGmqiYkwxFZOwAtg", Category.KNOWLEDGE),
        Item("Ciência Todo Dia", "UCn9Erjy00mpnWeLnRqhsA1g", Category.KNOWLEDGE),

        // ---- Esportes ----
        Item("Jovem Pan Esportes", "UCv-Nx8pSfG_LxbViMz14RWQ", Category.SPORTS),
        Item("TNT Sports Brasil", "UCs-6sCz2LJm1PrWQN4ErsPw", Category.SPORTS),
        Item("ESPN Brasil", "UCw5-xj3AKqEizC7MvHaIPqA", Category.SPORTS),
        Item("Paulistão", "UCaf4uhI8ItLyM_6kZ5I5Zdw", Category.SPORTS),
        Item("GoalTV Brasil", "UC6M7TLbFC0-KbbwxYmQZc1A", Category.SPORTS),
        Item("GPTV (automobilismo)", "UC9csiS6q_C3C0FYhyr1rnFA", Category.SPORTS, allDay = true),
        Item("Desimpedidos", "UCFjrDmEnxrG5TRGVO0TPHLA", Category.SPORTS),
        Item("Corinthians TV", "UCqRraVICLr0asn90cAvkIZQ", Category.SPORTS),
        Item("Grêmio TV", "UCHKbUAiKHsWCCZrkDY_PZ8Q", Category.SPORTS),
        Item("Inter (Sport Club Internacional)", "UC7hAvFDWwVajRqrI86KCoxA", Category.SPORTS),
        Item("TV Cruzeiro", "UCqifkpdmE1z3VhfQoJzwpJQ", Category.SPORTS),
        Item("Santos TV", "UC0uRT_armQXqds_rjTjqJ0g", Category.SPORTS),
        Item("Sinuca Nacional", "UCYbfu4T5j3_WafGuHUxVdMw", Category.SPORTS),
        Item("Portal Vaquejada", "UCKYoYTATztfcFR-zYZEQCsw", Category.SPORTS),

        // ---- Infantil (canais oficiais em português do Brasil) ----
        Item("TV Giramille", "UCp4E15Xy3-dY94-L5pfU49Q", Category.KIDS, allDay = true),
        Item("Peppa Pig Português Brasil", "UCNZKYIuXVgWmrqG5eRla4IA", Category.KIDS, allDay = true),
        Item("Bluey Português Brasil", "UCxTmdyNdj-s9t79UjVdLT_g", Category.KIDS),
        Item("Cartoon Network Brasil", "UC1toK6UDXwreacdepXYcyqA", Category.KIDS),
        Item("Nickelodeon em Português", "UCMryAHWeLf3TxDyDxSWs4AQ", Category.KIDS),
        Item("Pica-Pau em Português", "UCiFg-2CjsG_xcSsHNjDeLpw", Category.KIDS),
        Item("Masha e o Urso", "UCJKBSfD5JSUxGhriFeoPCCg", Category.KIDS, allDay = true),
        Item("Miraculous: As Aventuras de Ladybug", "UCBDEu1tO_K4CpfHJqo6jxmQ", Category.KIDS),
        Item("Crianças Diante do Trono", "UCyMRcSgL__Zw5jPtO7UI_iA", Category.KIDS, allDay = true),
        Item("Turma da Mônica", "UCV4XcEqBswMCryorV_gNENw", Category.KIDS),
        Item("Galinha Pintadinha", "UCBAb_DK4GYZqZR9MFA7y2Xg", Category.KIDS),
        Item("Mundo Bita", "UC0cGVh96osM7yqMu0ENSKKQ", Category.KIDS),
        Item("Luccas Toon", "UCD3Y8PJM8Dt9TlJBHj6GqTg", Category.KIDS),
        Item("Patati Patatá", "UCe-BBpsnL89BMr6WbvBQ9dw", Category.KIDS),
        Item("Bob Zoom", "UCZcsG6kUpOLQZZpTMSAernw", Category.KIDS),
        Item("3Palavrinhas", "UCb08zJgXapidkizIaEN5EfQ", Category.KIDS),
        Item("O Show da Luna!", "UC-adUJnjdrRnRlOJGoDtTqw", Category.KIDS),

        // ---- Fé e religião ----
        Item("TV Canção Nova", "UCVrKQMmA2ew9LFzeIDaOFgw", Category.FAITH, allDay = true),
        Item("TV Aparecida", "UCfYrK5JU5EznsnK3wQE7iIg", Category.FAITH, allDay = true),
        Item("Rede Vida", "UCi6mmUqfytngFLXbhPUDd1A", Category.FAITH, allDay = true),
        Item("TV Novo Tempo", "UC_OaSsAydgSIjUtjYn9qLog", Category.FAITH, allDay = true),
        Item("TV Evangelizar", "UCBpwS_TPjdLt_FLgl0ZtZAg", Category.FAITH, allDay = true),
        Item("TV Pai Eterno", "UCumLnAQDlMZ_CVbuGNwkgBg", Category.FAITH, allDay = true),
        Item("Santuário Nacional de Aparecida", "UCuSeVCzI21lPeKnIzZehFPQ", Category.FAITH),
        Item("Vatican News Português", "UCGYSq4b4DXmtK4jyq6r-FYg", Category.FAITH),
        Item("TV Perpétuo Socorro", "UCJd-MXoV6AUMnkMAJR-YzNQ", Category.FAITH),
        Item("Rede Século 21", "UCGm27Ndv8a-0yUJFVpRwkDQ", Category.FAITH),
        Item("TV Horizonte", "UC_n4rC_MIZVtpKHmtIc_QbQ", Category.FAITH),
        Item("Templo de Salomão", "UCq_5nc8bc273-g9GnKxB7Ig", Category.FAITH),
        Item("Igreja Mundial do Poder de Deus", "UC5UtCpmlRl32K9jKsOvQvkQ", Category.FAITH, allDay = true),
        Item("Igreja Cristã Maranata", "UCq7QhnR3nvvnzF_9MwrqnsA", Category.FAITH),
        Item("Rede Brasil (IEADPE)", "UCubxEhRi56_V4_eTzzcFwkA", Category.FAITH),
        Item("Assembleia de Deus Online", "UCo6dyGxKoMQawNU5yCrj-eg", Category.FAITH),
        Item("TV Mundo Maior (espírita)", "UCD5Vv5LQbDt8_qxsTftwy5w", Category.FAITH),
    )

    private val byUrl: Map<String, Item> by lazy { ITEMS.associateBy { it.url } }

    fun item(url: String): Item? = byUrl[url]

    fun of(category: Category): List<Item> = ITEMS.filter { it.category == category }

    /** Categoria do canal salvo: a escolhida ao adicionar ou a do catálogo. */
    fun categoryOf(e: YouTube.Entry): Category? = Category.of(e.category) ?: byUrl[e.url]?.category
}
