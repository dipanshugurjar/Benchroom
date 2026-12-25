import type { MootCase, CaseCategory, Difficulty, PracticeRole } from "./types";

/**
 * Benchroom Indian case library.
 *
 * Every entry below was assembled from sources that were actually retrieved and
 * read (see `sources`). Where a detail could not be confirmed it is either
 * omitted or the conflict is recorded in `verification.notes`.
 *
 * `argumentFraming` is DERIVED content: it restates the questions before the
 * court as practice framing for mooting. It is not the reported submissions of
 * counsel and is labelled as such in the interface.
 */

const CHECKED_ON = "2026-12-25";
const IK = (path: string) => `https://indiankanoon.org/doc/${path}/`;

export const CASES: MootCase[] = [
  {
    slug: "kesavananda-bharati-v-state-of-kerala",
    title:
      "His Holiness Kesavananda Bharati Sripadagalvaru & Ors. v. State of Kerala & Anr.",
    shortTitle: "Kesavananda Bharati v. State of Kerala",
    citation: "AIR 1973 SC 1461",
    citations: {
      air: "AIR 1973 SC 1461",
      scc: "(1973) 4 SCC 225",
    },
    year: 1973,
    judgmentDate: "1973-04-24",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Administrative Law"],
    difficulty: "Senior Counsel",
    bench: {
      strength: 13,
      judges: [
        "S.M. Sikri (CJ)",
        "J.M. Shelat",
        "K.S. Hegde",
        "A.N. Grover",
        "A.N. Ray",
        "P. Jaganmohan Reddy",
        "D.G. Palekar",
        "H.R. Khanna",
        "K.K. Mathew",
        "M.H. Beg",
        "S.N. Dwivedi",
        "A.K. Mukherjea",
        "Y.V. Chandrachud",
      ],
      presiding: "S.M. Sikri (CJ)",
    },
    summary:
      "A 13-judge Constitution Bench decided how far Parliament may amend the Constitution, holding that the amending power cannot destroy its basic structure.",
    materialFacts: [
      "Swami Kesavananda Bharati was the head of the Edneer Mutt in Kasaragod, Kerala.",
      "He filed a writ petition under Article 32 in 1970 challenging the Kerala Land Reforms Act and its amendments, which restricted the management of the Mutt's agricultural land.",
      "While the petition was pending, Parliament passed the 24th, 25th and 29th Constitutional Amendments.",
      "The petitioner amended his petition to challenge the constitutional validity of those amendments, and the matter was heard by a 13-judge bench.",
    ],
    parties: {
      petitioner: "His Holiness Kesavananda Bharati Sripadagalvaru & Ors.",
      respondent: "State of Kerala & Anr.",
    },
    proceduralPosture:
      "Writ Petition (Civil) No. 135 of 1970 under Article 32 before a 13-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the amending power under Article 368 is unlimited or subject to implied limitations.",
        provisions: ["Article 368"],
      },
      {
        id: "issue-2",
        text: "Whether the Constitution (24th), (25th) and (29th) Amendment Acts are constitutionally valid.",
        provisions: [
          "Constitution (24th Amendment) Act, 1971",
          "Constitution (25th Amendment) Act, 1971",
          "Constitution (29th Amendment) Act, 1972",
        ],
      },
      {
        id: "issue-3",
        text: "Whether fundamental rights can be abrogated or destroyed by exercise of the amending power.",
        provisions: ["Part III", "Article 13", "Article 368"],
      },
    ],
    provisions: [
      { label: "Article 368", note: "Procedure for amendment of the Constitution." },
      { label: "Article 13", note: "Laws inconsistent with fundamental rights." },
      {
        label: "Articles 31, 31A, 31B and 31C",
        note: "Saving of laws providing for acquisition of estates and related protections.",
      },
      {
        label: "Kerala Land Reforms Act, 1963 (as amended)",
        note: "The State legislation originally under challenge.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "The expression 'amend' in Article 368 carries with it the idea of preserving the identity of what is amended; a power to amend cannot be a power to destroy.",
        "Fundamental rights and judicial review are essential features; an amendment removing them is outside the constituent power altogether.",
        "The 24th Amendment's expansion of Article 368 cannot convert a limited power into an unlimited one.",
      ],
      respondent: [
        "Article 368 speaks of amendment 'by way of addition, variation or repeal'; the text imposes no implied limitation on the subject matter.",
        "The amending body, when exercising constituent power, is not a 'law' under Article 13, so amendments are not testable against Part III.",
        "Implied limitations would substitute judicial will for the constitutional text and are not discoverable in the Constitution.",
      ],
    },
    holding:
      "By a 7:6 majority the Court held that while Parliament's amending power under Article 368 is wide and extends to the fundamental rights, it cannot be exercised so as to damage, destroy or abrogate the basic structure or essential features of the Constitution.",
    reasoning: [
      "The 24th Amendment was upheld in full; the first part of Article 31C (inserted by the 25th Amendment) was upheld but the part excluding judicial review was struck down; the 29th Amendment was upheld.",
      "The Court overruled Golak Nath v. State of Punjab on the point that constitutional amendments are not 'law' within Article 13.",
      "The petition's challenge to the Kerala land reform laws failed.",
    ],
    outcome:
      "Constitution Bench 7:6 — basic structure doctrine laid down; the 24th and 29th Amendments upheld; part of Article 31C struck down.",
    significance:
      "Established the basic structure doctrine, entrenching limits on Parliament's constituent power and preserving judicial review as a core feature of the Constitution.",
    estimatedMinutes: 30,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("257876"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "The source page lists 12 judges and omits A.K. Mukherjea; the bench was 13. Exact paragraph-level SCC pinpoints are not recorded.",
    },
    hideJudgmentByDefault: true,
    tags: ["basic structure", "amending power", "Article 368", "judicial review"],
  },

  {
    slug: "maneka-gandhi-v-union-of-india",
    title: "Maneka Gandhi v. Union of India",
    shortTitle: "Maneka Gandhi v. Union of India",
    citation: "AIR 1978 SC 597",
    citations: {
      air: "AIR 1978 SC 597",
      scr: "1978 SCR (2) 621",
      scc: "(1978) 1 SCC 248",
    },
    year: 1978,
    judgmentDate: "1978-01-25",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Human Rights", "Administrative Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 7,
      judges: [
        "M.H. Beg (CJ)",
        "Y.V. Chandrachud",
        "P.N. Bhagwati",
        "V.R. Krishna Iyer",
        "N.L. Untwalia",
        "S.M. Fazal Ali",
        "P.S. Kailasam",
      ],
      presiding: "M.H. Beg (CJ)",
    },
    summary:
      "The Supreme Court read Articles 14, 19 and 21 together and held that 'procedure established by law' must be fair, just and reasonable.",
    materialFacts: [
      "By an order dated 2 July 1977 the Regional Passport Officer impounded Maneka Gandhi's passport 'in the public interest' under Section 10(3)(c) of the Passports Act, 1967.",
      "No reasons were furnished to her, despite a written request for the grounds of the order.",
      "She challenged the order under Article 32 alleging violation of Articles 14, 19 and 21.",
    ],
    parties: {
      petitioner: "Maneka Gandhi",
      respondent: "Union of India",
    },
    proceduralPosture: "Writ petition under Article 32 before a 7-judge bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the right to travel abroad is part of the right to personal liberty under Article 21.",
        provisions: ["Article 21"],
      },
      {
        id: "issue-2",
        text: "Whether 'procedure established by law' in Article 21 requires a fair, just and reasonable procedure.",
        provisions: ["Article 21"],
      },
      {
        id: "issue-3",
        text: "Whether Articles 14, 19 and 21 are mutually exclusive, and whether A.K. Gopalan should continue to govern.",
        provisions: ["Article 14", "Article 19", "Article 21"],
      },
    ],
    provisions: [
      { label: "Article 21", note: "Protection of life and personal liberty." },
      { label: "Article 14", note: "Equality before law." },
      { label: "Article 19(1)(a) and 19(1)(g)", note: "Speech and expression; profession." },
      {
        label: "Section 10(3)(c), Passports Act, 1967",
        note: "Impounding of a passport in the public interest.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "A right to travel abroad is an incident of personal liberty; impounding a passport without hearing the holder offends Article 21.",
        "The phrase 'procedure established by law' must take its colour from 'law' being reasonable, and an unfair procedure is no procedure at all.",
        "Articles 14, 19 and 21 form a single code of guarantees and cannot be read in watertight compartments.",
      ],
      respondent: [
        "The Passports Act prescribes a complete statutory procedure and the order was made within the four corners of Section 10(3)(c).",
        "Where the statute permits impounding 'in the public interest', disclosure of reasons may itself defeat the purpose.",
        "Article 21 requires only a procedure prescribed by a validly enacted law, without importing a substantive 'due process' test.",
      ],
    },
    holding:
      "The right to travel abroad is part of personal liberty under Article 21, and 'procedure established by law' must be fair, just and reasonable and not arbitrary or unfair. Articles 14, 19 and 21 are not mutually exclusive but are to be read together, overruling the contrary approach in A.K. Gopalan.",
    reasoning: [
      "The impounding order violated natural justice, since the petitioner was given no opportunity of being heard (audi alteram partem).",
      "Justice Kailasam dissented on the interpretation of Article 21.",
    ],
    outcome:
      "Writ petition allowed; the impounding order was quashed and the passport authorities were directed to return the passport.",
    significance:
      "A turning point that expanded Article 21 to require a fair and reasonable procedure and integrated Articles 14, 19 and 21, laying the foundation for the modern approach to personal liberty.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1766147"), kind: "judgment" },
      {
        label: "Official Supreme Court PDF",
        url: "https://api.sci.gov.in/jonew/judis/5154.pdf",
        kind: "judgment",
      },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "The official Supreme Court PDF appeared in search results but was not fetched; it is listed for reference.",
    },
    hideJudgmentByDefault: true,
    tags: ["Article 21", "due process", "personal liberty", "natural justice"],
  },

  {
    slug: "ks-puttaswamy-v-union-of-india",
    title: "Justice K.S. Puttaswamy (Retd.) & Anr. v. Union of India & Ors.",
    shortTitle: "K.S. Puttaswamy v. Union of India",
    citation: "AIR 2017 SC 4161",
    citations: { air: "AIR 2017 SC 4161", scc: "(2017) 10 SCC 1" },
    year: 2017,
    judgmentDate: "2017-08-24",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Human Rights"],
    difficulty: "Advanced",
    bench: {
      strength: 9,
      judges: [
        "J.S. Khehar (CJ)",
        "J. Chelameswar",
        "S.A. Bobde",
        "R.K. Agrawal",
        "R.F. Nariman",
        "A.M. Sapre",
        "D.Y. Chandrachud",
        "S.K. Kaul",
        "S. Abdul Nazeer",
      ],
      presiding: "J.S. Khehar (CJ)",
    },
    summary:
      "A nine-judge bench unanimously recognised the right to privacy as a fundamental right flowing from Articles 14, 19 and 21.",
    materialFacts: [
      "Retired Karnataka High Court judge K.S. Puttaswamy challenged the Aadhaar scheme, contending that mandatory collection of biometric data violated privacy.",
      "Because of conflicting precedents, a three-judge bench referred the question whether privacy is a fundamental right to a larger bench.",
      "A nine-judge Constitution Bench heard the reference.",
    ],
    parties: {
      petitioner: "Justice K.S. Puttaswamy (Retd.) & Anr.",
      respondent: "Union of India & Ors.",
    },
    proceduralPosture:
      "Writ Petition (Civil) No. 494 of 2012; reference to a nine-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the right to privacy is a fundamental right protected under the Constitution.",
        provisions: ["Article 21", "Article 14", "Article 19", "Part III"],
      },
      {
        id: "issue-2",
        text: "Whether M.P. Sharma and Kharak Singh, holding that privacy is not a fundamental right, should be overruled.",
        provisions: ["Article 21", "Article 32"],
      },
    ],
    provisions: [
      { label: "Article 21", note: "Life and personal liberty, the source of informational privacy." },
      { label: "Article 14", note: "Equality, relevant to arbitrariness in State intrusion." },
      { label: "Article 19", note: "Freedoms whose exercise presupposes privacy." },
      {
        label: "Proportionality standard",
        note: "Restrictions on privacy must satisfy legality, legitimate aim and proportionality.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "Privacy is intrinsic to the dignity and autonomy that Article 21 protects, and is a precondition for the meaningful exercise of Article 19 freedoms.",
        "Earlier decisions denying privacy relied on a narrow reading of Article 21 that no longer survives Maneka Gandhi and later authority.",
        "A State intrusion on privacy must satisfy the four-fold proportionality test, and a scheme of mandatory biometric collection fails it.",
      ],
      respondent: [
        "The Constitution contains no express guarantee of privacy and the framers' silence should not be filled by judicial implication.",
        "Privacy claims, if recognised, must yield to a legitimate State aim such as ensuring the delivery of welfare benefits and preventing fraud.",
        "Any recognition of privacy must be workable; a broad and undefined right risks paralysing routine administration.",
      ],
    },
    holding:
      "The nine-judge Bench unanimously held that the right to privacy is an intrinsic part of the right to life and personal liberty under Article 21 and is protected as a fundamental right under Part III, flowing from Articles 14, 19 and 21. It overruled M.P. Sharma v. Satish Chandra and Kharak Singh v. State of U.P., holding that any restriction on privacy must satisfy the tests of legality, legitimate State aim and proportionality.",
    reasoning: [
      "The validity of the Aadhaar scheme itself was left to be decided separately, and was dealt with later in Puttaswamy II (2018).",
    ],
    outcome:
      "Right to privacy declared a fundamental right 9:0; M.P. Sharma and Kharak Singh overruled.",
    significance:
      "Recognised privacy as a constitutionally protected fundamental right and set proportionality as the standard for State intrusions, reshaping Indian constitutional jurisprudence.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("91938676"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "No neutral (INSC) citation was verified; only the AIR and SCC citations were confirmed.",
    },
    hideJudgmentByDefault: true,
    tags: ["privacy", "Article 21", "proportionality", "Aadhaar"],
  },

  {
    slug: "navtej-singh-johar-v-union-of-india",
    title:
      "Navtej Singh Johar & Ors. v. Union of India (through Secretary, Ministry of Law and Justice)",
    shortTitle: "Navtej Singh Johar v. Union of India",
    citation: "AIR 2018 SC 4321",
    citations: { air: "AIR 2018 SC 4321", scc: "(2018) 10 SCC 1" },
    year: 2018,
    judgmentDate: "2018-09-06",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Human Rights", "Criminal Law"],
    difficulty: "Advanced",
    bench: {
      strength: 5,
      judges: [
        "Dipak Misra (CJ)",
        "R.F. Nariman",
        "A.M. Khanwilkar",
        "D.Y. Chandrachud",
        "Indu Malhotra",
      ],
      presiding: "Dipak Misra (CJ)",
    },
    summary:
      "The Court read down Section 377 IPC so that consensual sexual acts between adults in private ceased to be an offence.",
    materialFacts: [
      "Dancer Navtej Singh Johar and others filed a writ petition seeking to declare Section 377 IPC unconstitutional insofar as it criminalised consensual sexual acts between adults.",
      "The petitioners claimed violation of the rights to sexuality, sexual autonomy, privacy and dignity.",
      "The petition was referred to a five-judge Constitution Bench.",
    ],
    parties: {
      petitioner: "Navtej Singh Johar & Ors.",
      respondent:
        "Union of India through Secretary, Ministry of Law and Justice",
    },
    proceduralPosture:
      "Writ Petition (Criminal) No. 76 of 2016 before a five-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether Section 377 IPC, insofar as it criminalises consensual sexual acts between adults in private, violates Articles 14, 15, 19 and 21.",
        provisions: ["Article 14", "Article 15", "Article 19", "Article 21", "Section 377 IPC"],
      },
      {
        id: "issue-2",
        text: "Whether Suresh Kumar Koushal v. Naz Foundation should be reconsidered.",
        provisions: ["Article 21", "Article 32"],
      },
    ],
    provisions: [
      { label: "Section 377, Indian Penal Code, 1860", note: "Unnatural offences." },
      { label: "Article 14", note: "Equality before law." },
      { label: "Article 15", note: "Prohibition of discrimination." },
      { label: "Article 21", note: "Dignity and personal liberty." },
    ],
    argumentFraming: {
      petitioner: [
        "Criminalising consensual intimacy between adults is irrational and arbitrary, failing the Article 14 test.",
        "The provision burdens a class defined by a constitutionally protected characteristic, engaging Article 15.",
        "Dignity, privacy and autonomy under Article 21 cannot coexist with the threat of penal sanction for private consensual conduct.",
      ],
      respondent: [
        "Section 377 is a gender-neutral provision tracing to the text of the statute and does not by itself target any class.",
        "In the absence of legislative change, the Court should defer to Parliament, which is better placed to weigh social considerations.",
        "The provision continues to serve a legitimate purpose in penalising non-consensual and exploitative conduct.",
      ],
    },
    holding:
      "Criminalising consensual carnal intercourse between adults in private is irrational, arbitrary and manifestly unconstitutional, violating Articles 14, 15, 19 and 21. Section 377 was read down so as not to apply to consensual sexual acts between adults; it continues to apply to non-consensual acts, acts with minors and bestiality. Suresh Kumar Koushal was overruled.",
    reasoning: [
      "The Court effectively restored the reasoning of the Delhi High Court in Naz Foundation.",
      "The judgment was unanimous across the five judges.",
    ],
    outcome:
      "Petition allowed; Section 377 IPC read down to decriminalise consensual same-sex acts between adults; Suresh Kumar Koushal overruled.",
    significance:
      "Decriminalised consensual homosexuality in India and affirmed the constitutional rights of LGBT persons to equality, dignity, privacy and autonomy.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent", "prosecution"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("168671544"), kind: "judgment" },
    ],
    verification: { status: "verified", checkedOn: CHECKED_ON },
    hideJudgmentByDefault: true,
    tags: ["Section 377", "dignity", "equality", "privacy", "Article 15"],
  },

  {
    slug: "shreya-singhal-v-union-of-india",
    title: "Shreya Singhal v. Union of India",
    shortTitle: "Shreya Singhal v. Union of India",
    citation: "AIR 2015 SC 1523",
    citations: {
      air: "AIR 2015 SC 1523",
      scc: "(2015) 5 SCC 1",
    },
    year: 2015,
    judgmentDate: "2015-03-24",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Criminal Law", "Human Rights"],
    difficulty: "Intermediate",
    bench: {
      strength: 2,
      judges: ["J. Chelameswar", "R.F. Nariman"],
      presiding: "J. Chelameswar",
    },
    summary:
      "Section 66A of the IT Act was struck down as vague and overbroad, while Sections 69A and 79 were upheld with the latter read down.",
    materialFacts: [
      "Arising from arrests over social media posts, law student Shreya Singhal and others filed writ petitions challenging Section 66A of the Information Technology Act, 2000.",
      "Section 66A penalised sending grossly offensive, annoying or menacing messages online.",
      "Sections 69A (blocking) and 79 (intermediary liability) were also under challenge.",
    ],
    parties: {
      petitioner: "Shreya Singhal",
      respondent: "Union of India",
    },
    proceduralPosture:
      "Writ Petition (Criminal) No. 167 of 2012 with connected petitions before a two-judge bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether Section 66A of the IT Act, 2000 violates Article 19(1)(a) and is not saved by Article 19(2).",
        provisions: ["Article 19(1)(a)", "Article 19(2)", "Section 66A IT Act"],
      },
      {
        id: "issue-2",
        text: "Whether Sections 69A and 79 of the IT Act are constitutionally valid.",
        provisions: ["Section 69A IT Act", "Section 79 IT Act", "Article 19", "Article 14"],
      },
    ],
    provisions: [
      { label: "Article 19(1)(a)", note: "Freedom of speech and expression." },
      { label: "Article 19(2)", note: "Reasonable restrictions." },
      { label: "Section 66A, IT Act, 2000", note: "Struck down." },
      { label: "Section 69A, IT Act, 2000", note: "Upheld with procedural safeguards." },
      { label: "Section 79, IT Act, 2000", note: "Read down to require actual knowledge." },
    ],
    argumentFraming: {
      petitioner: [
        "Section 66A uses terms such as 'grossly offensive' and 'annoying' that have no ascertainable legal standard, making the provision vague.",
        "By penalising speech without any requirement of incitement, the section punishes advocacy rather than harm and falls outside Article 19(2).",
        "The chilling effect of the provision is itself a constitutional injury that cannot be cured by reading it down.",
      ],
      respondent: [
        "The section targets messages sent in a hostile manner to cause harm, and can be read down to serve a legitimate aim.",
        "Parliament is entitled to address rapidly evolving online harms, and the Court should not substitute its own legislative judgment.",
        "Safeguards exist in the Criminal Procedure Code against misuse.",
      ],
    },
    holding:
      "Section 66A was vague and overbroad, did not distinguish advocacy from incitement, and created a chilling effect on protected speech; the terms used fell outside the reasonable restrictions in Article 19(2), so it was unconstitutional and not severable. Section 69A and the related blocking rules were upheld as valid with procedural safeguards, and Section 79 was read down to require actual knowledge.",
    reasoning: [
      "The Court examined the distinction between advocacy and incitement as central to assessing free speech restrictions.",
      "Because the offending terms permeated the section, it could not be saved by severing parts of it.",
    ],
    outcome:
      "Petition allowed in part; Section 66A struck down as unconstitutional; Sections 69A and 79 upheld, with Section 79 read down.",
    significance:
      "A landmark for online free speech, striking down a widely abused provision and affirming that restrictions on speech must fall within Article 19(2).",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent", "prosecution"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("110813550"), kind: "judgment" },
    ],
    verification: { status: "verified", checkedOn: CHECKED_ON },
    hideJudgmentByDefault: true,
    tags: ["free speech", "Article 19(1)(a)", "vagueness", "intermediary liability"],
  },

  {
    slug: "vishaka-v-state-of-rajasthan",
    title: "Vishaka & Ors. v. State of Rajasthan & Ors.",
    shortTitle: "Vishaka v. State of Rajasthan",
    citation: "AIR 1997 SC 3011",
    citations: { air: "AIR 1997 SC 3011", scc: "(1997) 6 SCC 241" },
    year: 1997,
    judgmentDate: "1997-08-13",
    court: "Supreme Court of India",
    primaryCategory: "Labour Law",
    categories: ["Labour Law", "Human Rights", "Constitutional Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 3,
      judges: ["J.S. Verma (CJ)", "Sujata V. Manohar", "B.N. Kirpal"],
      presiding: "J.S. Verma (CJ)",
    },
    summary:
      "The Court laid down binding guidelines on sexual harassment at the workplace, filling a legislative vacuum with reference to CEDAW.",
    materialFacts: [
      "A class action public interest litigation was filed by women's groups and NGOs, led by Vishaka, following the alleged gang rape of social worker Bhanwari Devi in Rajasthan.",
      "The petition sought enforcement of the fundamental rights of working women and prevention of sexual harassment at the workplace.",
      "There was no domestic legislation on the subject at the time.",
    ],
    parties: {
      petitioner: "Vishaka & Ors.",
      respondent: "State of Rajasthan & Ors.",
    },
    proceduralPosture: "Public interest petition before a three-judge bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether sexual harassment at the workplace violates Articles 14, 15, 19(1)(g) and 21.",
        provisions: ["Article 14", "Article 15", "Article 19(1)(g)", "Article 21"],
      },
      {
        id: "issue-2",
        text: "Whether international conventions such as CEDAW can be relied upon to fill a legislative vacuum.",
        provisions: ["Article 253", "CEDAW"],
      },
      {
        id: "issue-3",
        text: "Whether the Supreme Court may lay down binding guidelines in the absence of legislation.",
        provisions: ["Article 32", "Article 141"],
      },
    ],
    provisions: [
      { label: "Article 15", note: "Prohibition of discrimination on grounds of sex." },
      { label: "Article 19(1)(g)", note: "Right to practise any profession." },
      { label: "Article 21", note: "Dignity and personal liberty." },
      { label: "Article 253", note: "Legislation to give effect to international agreements." },
      { label: "CEDAW", note: "Convention on the Elimination of All Forms of Discrimination Against Women." },
    ],
    argumentFraming: {
      petitioner: [
        "Gender equality and dignity under Articles 14, 15 and 21 are violated where the workplace exposes women to harassment without redress.",
        "The right to carry on an occupation under Article 19(1)(g) is illusory if access to the workplace requires submitting to harassment.",
        "International obligations, including CEDAW, inform the content of these rights and supply the standard to be applied.",
      ],
      respondent: [
        "Sexual harassment is a matter for the legislature, and the Court should not legislate guidelines.",
        "Existing penal law adequately addresses the conduct alleged, and the State has taken administrative steps.",
        "Guidelines issued by the Court may conflict with the scheme of service law and lack statutory sanction.",
      ],
    },
    holding:
      "Sexual harassment of working women violates the fundamental rights to gender equality, to work with human dignity and to life and liberty under Articles 14, 15, 19(1)(g) and 21. In the absence of any domestic law, the Court laid down detailed guidelines based on international conventions including CEDAW, to be observed at all workplaces until appropriate legislation was enacted.",
    reasoning: [
      "The Vishaka Guidelines were to operate as binding law under Article 141 until Parliament legislated.",
      "They were later codified in the Sexual Harassment of Women at Workplace (POSH) Act, 2013.",
    ],
    outcome:
      "Petition disposed of; the Court issued the Vishaka Guidelines on prevention and redressal of sexual harassment at the workplace.",
    significance:
      "Created India's first binding framework on workplace sexual harassment and internationalised the use of conventions in constitutional interpretation.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1031794"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "The case is frequently cited as WP (Criminal) Nos. 666-670 of 1992; the writ petition numbers were not confirmed from the source and are therefore not stated.",
    },
    hideJudgmentByDefault: true,
    tags: ["sexual harassment", "CEDAW", "Article 21", "workplace dignity"],
  },

  {
    slug: "indra-sawhney-v-union-of-india",
    title: "Indra Sawhney & Ors. v. Union of India & Ors.",
    shortTitle: "Indra Sawhney v. Union of India",
    citation: "AIR 1993 SC 477",
    citations: { air: "AIR 1993 SC 477", scc: "1992 Supp (3) SCC 217" },
    year: 1992,
    judgmentDate: "1992-11-16",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Administrative Law"],
    difficulty: "Advanced",
    bench: {
      strength: 9,
      judges: [
        "M.H. Kania (CJ)",
        "M.N. Venkatachaliah",
        "S. Ratnavel Pandian",
        "T.K. Thommen",
        "A.M. Ahmadi",
        "Kuldip Singh",
        "P.B. Sawant",
        "R.M. Sahai",
        "B.P. Jeevan Reddy",
      ],
      presiding: "M.H. Kania (CJ)",
    },
    summary:
      "The nine-judge bench upheld 27% OBC reservation while introducing the creamy layer exclusion and the 50% ceiling.",
    materialFacts: [
      "The B.P. Mandal Commission, appointed under Article 340 in 1979, recommended 27% reservation for Other Backward Classes in central government jobs.",
      "Acting on it a decade later, the Central Government issued an Office Memorandum dated 13 August 1990 providing 27% reservation for Socially and Educationally Backward Classes.",
      "The memorandum was challenged and the matter was referred to a nine-judge bench.",
    ],
    parties: {
      petitioner: "Indra Sawhney & Ors.",
      respondent: "Union of India & Ors.",
    },
    proceduralPosture:
      "Batch of writ petitions heard by a nine-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the 27% OBC reservation is constitutional.",
        provisions: ["Article 16(4)", "Article 15(4)", "Article 14"],
      },
      {
        id: "issue-2",
        text: "Whether caste alone can be the basis for identifying backwardness.",
        provisions: ["Article 16(4)", "Article 340"],
      },
      {
        id: "issue-3",
        text: "Whether the 'creamy layer' within backward classes must be excluded.",
        provisions: ["Article 16(4)", "Article 14"],
      },
      {
        id: "issue-4",
        text: "Whether reservation can exceed 50% and whether Article 16(4) permits reservation in promotions.",
        provisions: ["Article 16(4)", "Article 335"],
      },
    ],
    provisions: [
      { label: "Article 16(4)", note: "Reservation of appointments for backward classes." },
      { label: "Article 15(4)", note: "Special provisions for backward classes." },
      { label: "Article 340", note: "Appointment of a commission to investigate backward classes." },
      { label: "Article 335", note: "Claims of Scheduled Castes and Tribes to services." },
    ],
    argumentFraming: {
      petitioner: [
        "Reservation that rests on caste alone perpetuates the very discrimination Article 16 forbids and offends the equality code.",
        "Article 16(4) is an exception to Article 16(1) and must be construed strictly; it cannot swallow the rule.",
        "An indefinite, open-ended reservation without a means test denies equal opportunity to the general category.",
      ],
      respondent: [
        "Backwardness in India is socially and educationally produced by caste, so caste is a legitimate and necessary indicator.",
        "Article 16(4) is an enabling provision that must be given effect to achieve substantive equality, not read as a narrow exception.",
        "The identification of backward classes is entrusted to the executive acting on the Mandal Commission's findings, and the Court should not re-evaluate the data.",
      ],
    },
    holding:
      "The Court upheld 27% reservation for OBCs in central government posts, holding that caste is an acceptable indicator of social and educational backwardness rather than economic criteria alone. The creamy layer must be excluded from reservation. Total reservation ordinarily should not exceed 50%, and Article 16(4) does not provide for reservation in promotions.",
    reasoning: [
      "The judgment is the foundational modern authority on reservation law and is still central to Indian equality jurisprudence.",
    ],
    outcome:
      "The 27% OBC reservation (Office Memorandum dated 13 August 1990) upheld subject to exclusion of the creamy layer; reservation capped at 50%; reservation in promotions under Article 16(4) held impermissible.",
    significance:
      "Established the creamy layer principle and the 50% ceiling, shaping the constitutional law of substantive equality.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1363234"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "The source page spells one judge as 'S. Ranavel Pandian', i.e. S. Ratnavel Pandian.",
    },
    hideJudgmentByDefault: true,
    tags: ["reservation", "Article 16(4)", "creamy layer", "equality"],
  },

  {
    slug: "minerva-mills-v-union-of-india",
    title: "Minerva Mills Ltd. & Ors. v. Union of India & Ors.",
    shortTitle: "Minerva Mills v. Union of India",
    citation: "AIR 1980 SC 1789",
    citations: { air: "AIR 1980 SC 1789", scc: "(1980) 3 SCC 625" },
    year: 1980,
    judgmentDate: "1980-07-31",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Corporate Law"],
    difficulty: "Advanced",
    bench: {
      strength: 5,
      judges: [
        "Y.V. Chandrachud (CJ)",
        "P.N. Bhagwati",
        "A.C. Gupta",
        "N.L. Untwalia",
        "P.S. Kailasam",
      ],
      presiding: "Y.V. Chandrachud (CJ)",
    },
    summary:
      "Two provisions of the 42nd Amendment were struck down for disturbing the balance between fundamental rights and Directive Principles and for seeking to make the amending power unlimited.",
    materialFacts: [
      "Minerva Mills Ltd., a textile company, was facing proceedings under the Industries (Development and Regulation) Act, 1951, including a committee investigation of 1970.",
      "In connected proceedings it challenged Sections 4 and 55 of the Constitution (42nd Amendment) Act, 1976.",
      "Section 4 extended Article 31C to give primacy to all Directive Principles over Articles 14 and 19; Section 55 sought to confer unlimited amending power on Parliament.",
    ],
    parties: {
      petitioner: "Minerva Mills Ltd. & Ors.",
      respondent: "Union of India & Ors.",
    },
    proceduralPosture:
      "Writ petitions before a five-judge bench of the Supreme Court.",
    issues: [
      {
        id: "issue-1",
        text: "Whether Sections 4 and 55 of the 42nd Amendment Act are beyond Parliament's amending power under Article 368.",
        provisions: ["Article 368", "Article 31C"],
      },
      {
        id: "issue-2",
        text: "Whether Directive Principles can be given primacy over fundamental rights.",
        provisions: ["Article 31C", "Articles 38, 39", "Articles 14, 19"],
      },
      {
        id: "issue-3",
        text: "Whether the amending power can be made unlimited by constitutional amendment.",
        provisions: ["Article 368"],
      },
    ],
    provisions: [
      { label: "Article 31C", note: "Saving of laws giving effect to certain Directive Principles." },
      { label: "Article 368", note: "Amending power; the amendment sought to make it unlimited." },
      { label: "Article 38", note: "Directive Principle on social order." },
      {
        label: "Sections 4 and 55, Constitution (42nd Amendment) Act, 1976",
        note: "Impugned provisions.",
      },
      {
        label: "Industries (Development and Regulation) Act, 1951",
        note: "Statute under which the undertaking was being investigated.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "By subordinating Articles 14 and 19 to every Directive Principle, Section 4 destroyed a harmony that the Constitution treats as essential.",
        "An amendment conferring unlimited power of amendment is self-destructive: it would authorise the destruction of the Constitution itself.",
        "Judicial review is part of the basic structure and cannot be ousted by an amendment.",
      ],
      respondent: [
        "Directive Principles are fundamental in the governance of the country and Article 31C is a legitimate means of giving them effect.",
        "The amending power is plenary, and once the basic structure doctrine is accepted the Court should not second-guess the manner in which the balance is struck.",
        "Socio-economic legislation aimed at taking over mismanaged undertakings requires protection from challenge under Articles 14 and 19.",
      ],
    },
    holding:
      "The second part of Section 4 (extending Article 31C to all Directive Principles) destroyed the essential balance between fundamental rights and Directive Principles and was void. Section 55, which sought to give Parliament unlimited power to amend the Constitution, was also struck down as it violated the basic structure. Kesavananda Bharati was reaffirmed, together with the power of judicial review as part of that basic structure.",
    reasoning: [
      "Fundamental rights and Directive Principles are complementary, and neither can be given absolute primacy over the other.",
      "A limited amending power is itself an essential feature of the Constitution.",
    ],
    outcome:
      "Petition allowed in part; Sections 4 and 55 of the 42nd Amendment Act, 1976 struck down as unconstitutional and void; the basic structure doctrine reaffirmed.",
    significance:
      "A key reinforcement of the basic structure doctrine, confirming that Parliament's amending power is not unlimited.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1939993"), kind: "judgment" },
    ],
    verification: { status: "verified", checkedOn: CHECKED_ON },
    hideJudgmentByDefault: true,
    tags: ["basic structure", "Article 31C", "Directive Principles", "42nd Amendment"],
  },

  {
    slug: "ak-gopalan-v-state-of-madras",
    title: "A.K. Gopalan v. State of Madras",
    shortTitle: "A.K. Gopalan v. State of Madras",
    citation: "AIR 1950 SC 27",
    citations: { air: "AIR 1950 SC 27", scr: "1950 SCR 88" },
    year: 1950,
    judgmentDate: "1950-05-19",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Criminal Law"],
    difficulty: "Senior Counsel",
    bench: {
      strength: 6,
      judges: [
        "Hiralal J. Kania (CJ)",
        "Saiyid Fazal Ali",
        "M. Patanjali Sastri",
        "Mehr Chand Mahajan",
        "Sudhi Ranjan Das",
        "B.K. Mukherjea",
      ],
      presiding: "Hiralal J. Kania (CJ)",
    },
    summary:
      "An early preventive-detention case in which the Court read Article 21 narrowly and treated Articles 19 and 21 as mutually exclusive; later overruled in substance by Maneka Gandhi.",
    materialFacts: [
      "A.K. Gopalan had been in detention since 1947 under various orders; his ordinary criminal convictions were set aside.",
      "On 1 March 1950 he was served a fresh detention order under Section 3(1) of the Preventive Detention Act, 1950.",
      "He filed a petition under Article 32 seeking a writ of habeas corpus, challenging the validity of the Act.",
    ],
    parties: {
      petitioner: "A.K. Gopalan",
      respondent: "State of Madras",
    },
    proceduralPosture: "Petition No. XIII of 1950 under Article 32.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the Preventive Detention Act, 1950 violated Articles 13, 19, 21 and 22.",
        provisions: ["Article 13", "Article 19", "Article 21", "Article 22", "Preventive Detention Act, 1950"],
      },
      {
        id: "issue-2",
        text: "Whether Article 21 requires a 'due process' standard.",
        provisions: ["Article 21"],
      },
      {
        id: "issue-3",
        text: "Whether the validity of a preventive detention law can be tested against Article 19.",
        provisions: ["Article 19", "Article 22"],
      },
    ],
    provisions: [
      { label: "Article 21", note: "Construed narrowly as requiring only a procedure prescribed by law." },
      { label: "Article 22", note: "Protection against arrest and detention." },
      { label: "Article 19", note: "Held to operate in a field separate from detention." },
      {
        label: "Preventive Detention Act, 1950",
        note: "Sections 3, 7, 8, 10, 12 and 14 were in issue; Section 14 was struck down.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "A statute permitting detention without communicating the grounds is destructive of liberty and cannot satisfy Article 22(5).",
        "Article 21's guarantee is illusory if any procedure, however arbitrary, is sufficient; a just procedure is implicit in the guarantee of personal liberty.",
        "Detention laws must be tested against the substantive freedoms in Article 19, since liberty is a single, indivisible guarantee.",
      ],
      respondent: [
        "Article 21 speaks of 'procedure established by law' and the procedure here is prescribed by a validly enacted statute.",
        "The Constitution deals separately with preventive detention in Article 22, which shows that Articles 19 and 21 are not to be conflated.",
        "National security considerations require that grounds may be withheld in appropriate cases.",
      ],
    },
    holding:
      "By a bare majority the Court held that the Preventive Detention Act, 1950, except Section 14, was valid. It held that 'procedure established by law' under Article 21 required only a procedure prescribed by a validly enacted law, not a 'due process' test of fairness, and that Articles 19 and 21 operated in mutually exclusive fields. Section 14, which barred disclosure of the grounds of detention, was struck down as violating Article 22(5).",
    reasoning: [
      "Justice Fazl Ali, and on some points Justice Mahajan, dissented.",
      "The narrow construction of Article 21 was later overruled in substance by Maneka Gandhi (1978), which read Articles 19 and 21 together and required a fair procedure.",
    ],
    outcome:
      "Habeas corpus petition dismissed (majority upheld the Act); Section 14 of the Preventive Detention Act, 1950 declared unconstitutional.",
    significance:
      "India's early landmark construing Article 21 narrowly; it is now studied chiefly for how and why it was displaced.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1857950"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "The source's bench tag lists only 4 judges; the printed bench and headnote confirm 6 (adding Patanjali Sastri and S.R. Das).",
    },
    hideJudgmentByDefault: true,
    tags: ["preventive detention", "Article 21", "Article 22", "habeas corpus"],
  },

  {
    slug: "mc-mehta-v-union-of-india-oleum-gas",
    title:
      "M.C. Mehta & Anr. v. Union of India & Ors. (Oleum Gas Leak case)",
    shortTitle: "M.C. Mehta v. Union of India",
    citation: "AIR 1987 SC 1086",
    citations: {
      air: "AIR 1987 SC 1086",
      scr: "1987 SCR (1) 819",
      scc: "(1987) 1 SCC 395",
    },
    year: 1986,
    judgmentDate: "1986-12-20",
    court: "Supreme Court of India",
    primaryCategory: "Environmental Law",
    categories: ["Environmental Law", "Civil Law", "Human Rights"],
    difficulty: "Intermediate",
    bench: {
      strength: 5,
      judges: [
        "P.N. Bhagwati (CJ)",
        "Ranganath Misra",
        "G.L. Oza",
        "M.M. Dutt",
        "K.N. Singh",
      ],
      presiding: "P.N. Bhagwati (CJ)",
    },
    summary:
      "The Court departed from Rylands v. Fletcher and laid down absolute liability for enterprises engaged in hazardous activities, while expanding the compensatory reach of Article 32.",
    materialFacts: [
      "Environmental lawyer M.C. Mehta filed a public interest writ petition concerning pollution from Shriram Foods and Fertiliser Industries' caustic chlorine plant in Delhi.",
      "On 4 and 6 December 1985 oleum gas escaped from one of the plant's units, causing deaths and widespread harm.",
      "Applications were filed seeking compensation for the victims.",
    ],
    parties: {
      petitioner: "M.C. Mehta & Anr.",
      respondent: "Union of India & Ors.",
    },
    proceduralPosture: "Public interest writ petition under Article 32.",
    issues: [
      {
        id: "issue-1",
        text: "The scope of the Supreme Court's jurisdiction under Article 32 to award compensation for violation of fundamental rights.",
        provisions: ["Article 32", "Article 21"],
      },
      {
        id: "issue-2",
        text: "Whether a private corporation engaged in a hazardous industry is subject to Article 21 discipline as 'other authority' under Article 12.",
        provisions: ["Article 12", "Article 21"],
      },
      {
        id: "issue-3",
        text: "The standard of liability of enterprises engaged in hazardous activities.",
        provisions: ["Law of torts", "Environment (Protection) Act, 1986"],
      },
    ],
    provisions: [
      { label: "Article 32", note: "Writ jurisdiction; held to be remedial and compensatory." },
      { label: "Article 21", note: "Right to life, including the right to a clean environment." },
      { label: "Article 12", note: "'State' — the question of Shriram's status was left open." },
      {
        label: "Environment (Protection) Act, 1986",
        note: "Enacted during the period of the litigation.",
      },
      {
        label: "Rylands v. Fletcher",
        note: "English rule of strict liability, departed from in this judgment.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "An enterprise which introduces a hazardous activity into its neighbourhood owes an absolute duty to the community, and exceptions such as act of God or third-party acts have no place in such a duty.",
        "Article 32 is a remedial jurisdiction and the Court can award compensation where a fundamental right under Article 21 has been violated by pollution.",
        "Where deaths and injuries result from an escape of oleum, the enterprise cannot escape liability by pointing to the absence of negligence.",
      ],
      respondent: [
        "Liability in the absence of fault departs from settled tort law and would impose an unsustainable burden on industry.",
        "Compensation claims involve disputed questions of fact unsuited to writ jurisdiction, and should be tried by a civil court.",
        "The undertaking operates under statutory approvals and the escape was an unforeseen accident.",
      ],
    },
    holding:
      "The Court departed from the strict rule in Rylands v. Fletcher and laid down the principle of absolute liability: an enterprise engaged in a hazardous or inherently dangerous activity owes an absolute and non-delegable duty to the community, and if harm results it is absolutely liable to compensate, without exceptions. Article 32 jurisdiction is remedial and can award compensation for infringement of fundamental rights, and the question whether Shriram was an 'authority' under Article 12 was left open.",
    reasoning: [
      "The Court directed that compensation claims be adjudicated, with the Delhi Legal Aid and Advice Board assisting the victims.",
      "No final ruling was given on Shriram's Article 12 status.",
    ],
    outcome:
      "Claims disposed of with the absolute liability principle laid down and directions for adjudication of compensation.",
    significance:
      "Established the doctrine of absolute liability for hazardous industries and expanded the compensatory reach of Article 32, shaping Indian environmental and tort law.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1486949"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "A related judgment in the same litigation was delivered on 17 February 1986 (Indian Kanoon doc 1599374).",
    },
    hideJudgmentByDefault: true,
    tags: ["absolute liability", "hazardous industry", "Article 32", "environment"],
  },

  {
    slug: "bachan-singh-v-state-of-punjab",
    title: "Bachan Singh v. State of Punjab",
    shortTitle: "Bachan Singh v. State of Punjab",
    citation: "AIR 1980 SC 898",
    citations: { air: "AIR 1980 SC 898", scc: "(1980) 2 SCC 684" },
    year: 1980,
    judgmentDate: "1980-05-09",
    court: "Supreme Court of India",
    primaryCategory: "Criminal Law",
    categories: ["Criminal Law", "Constitutional Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 5,
      judges: [
        "Y.V. Chandrachud (CJ)",
        "A.C. Gupta",
        "N.L. Untwalia",
        "P.N. Bhagwati",
        "R.S. Sarkaria",
      ],
      presiding: "Y.V. Chandrachud (CJ)",
    },
    summary:
      "The Constitution Bench upheld the death penalty and framed the 'rarest of rare' standard for capital sentencing under Section 354(3) CrPC.",
    materialFacts: [
      "Bachan Singh was convicted and sentenced to death under Section 302 IPC by the Sessions Court for the murders of Desa Singh, Durga Bai and Veeran Bai; the High Court confirmed the sentence.",
      "On his appeal by special leave, a two-judge bench doubted the correctness of Rajendra Prasad v. State of U.P. and referred the validity of the death penalty and of the sentencing procedure to a Constitution Bench.",
      "The Constitution Bench heard the reference.",
    ],
    parties: {
      petitioner: "Bachan Singh",
      respondent: "State of Punjab",
    },
    proceduralPosture:
      "Criminal appeal by special leave; reference to a five-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the death penalty for murder under Section 302 IPC is unconstitutional as violative of Articles 14, 19 and 21.",
        provisions: ["Article 14", "Article 19", "Article 21", "Section 302 IPC"],
      },
      {
        id: "issue-2",
        text: "Whether the sentencing procedure in Section 354(3) CrPC is unconstitutional for vesting unguided and untrammelled discretion.",
        provisions: ["Section 354(3) CrPC"],
      },
      {
        id: "issue-3",
        text: "Whether the facts found constituted 'special reasons' for awarding the death sentence.",
        provisions: ["Section 354(3) CrPC", "Section 302 IPC"],
      },
    ],
    provisions: [
      { label: "Section 302, Indian Penal Code, 1860", note: "Punishment for murder." },
      {
        label: "Section 354(3), Code of Criminal Procedure, 1973",
        note: "Requirement to record special reasons for a death sentence.",
      },
      { label: "Articles 14, 19 and 21", note: "Grounds of the constitutional challenge." },
    ],
    argumentFraming: {
      petitioner: [
        "A sentencing provision that leaves the choice between life and death to unstructured discretion is arbitrary and fails Article 14.",
        "The death penalty is disproportionate, irreversible and serves no uniquely deterrent purpose, and thus offends the guarantees in Articles 19 and 21.",
        "Where the law offers no objective standard to distinguish who dies and who lives, the procedure is unreasonable.",
      ],
      respondent: [
        "Penal laws are not, in pith and substance, subject to Article 19, and deprivation of life under a validly prescribed procedure does not offend Article 21.",
        "Section 354(3) requires the Court to record special reasons, which itself disciplines the sentencing discretion.",
        "The legislature has abolished the mandatory death sentence and thereby narrowed the class of cases in which death may be awarded.",
      ],
    },
    holding:
      "The majority upheld the constitutional validity of the death penalty under Section 302 IPC and of the sentencing discretion under Section 354(3) CrPC. The death sentence should be imposed only in the 'rarest of rare' cases where the alternative of life imprisonment is unquestionably foreclosed, after recording special reasons and weighing aggravating and mitigating circumstances.",
    reasoning: [
      "Justice Bhagwati dissented, holding the death penalty unconstitutional.",
      "The Court required individualised sentencing with a balance of aggravating and mitigating circumstances.",
    ],
    outcome:
      "Death sentence and the constitutional validity of the death penalty upheld (majority 4:1); appeal dismissed.",
    significance:
      "Foundational judgment establishing the 'rarest of rare' doctrine that governs the award of the death penalty.",
    estimatedMinutes: 20,
    roles: ["prosecution", "defence", "petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1235094"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "SCR citation conflicts across sources and is therefore not stated. The very long judgment was retrieved in part; the bench, date and issues were confirmed from the page.",
    },
    hideJudgmentByDefault: true,
    tags: ["death penalty", "rarest of rare", "sentencing", "Section 354(3)"],
  },

  {
    slug: "sp-chengalvaraya-naidu-v-jagannath",
    title:
      "S.P. Chengalvaraya Naidu (dead) by LRs v. Jagannath (dead) by LRs",
    shortTitle: "Chengalvaraya Naidu v. Jagannath",
    citation: "AIR 1994 SC 853",
    citations: { air: "AIR 1994 SC 853", scc: "1994 SCC (1) 1" },
    year: 1993,
    judgmentDate: "1993-10-27",
    court: "Supreme Court of India",
    primaryCategory: "Civil Law",
    categories: ["Civil Law", "Contract Law"],
    difficulty: "Beginner",
    bench: {
      strength: 2,
      judges: ["Kuldip Singh", "P.B. Sawant"],
      presiding: "Kuldip Singh",
    },
    summary:
      "A decree obtained by suppressing a vital document was held to be a nullity: fraud vitiates all judicial acts, and a litigant must come to court with clean hands.",
    materialFacts: [
      "Jagannath bought certain property at a court auction on behalf of the decree-holder Chunilal Sowcar.",
      "In 1945 he executed a registered release deed (Exhibit B-15) relinquishing all his rights in the property in favour of Chunilal Sowcar.",
      "Without disclosing that deed, he filed a partition suit and obtained a preliminary decree; the defendants challenged the final decree on the ground that the preliminary decree was obtained by fraud.",
      "The trial court dismissed the application for a final decree, but the High Court reversed it.",
    ],
    parties: {
      petitioner: "S.P. Chengalvaraya Naidu (dead) by LRs",
      respondent: "Jagannath (dead) by LRs",
    },
    proceduralPosture:
      "Civil appeal by certificate against the High Court's reversal of the trial court's order.",
    issues: [
      {
        id: "issue-1",
        text: "Whether a preliminary decree obtained by suppressing a vital registered release deed (fraud and non-disclosure) is a nullity that can be challenged.",
        provisions: ["General principle: fraud vitiates judicial acts", "Code of Civil Procedure, 1908"],
      },
      {
        id: "issue-2",
        text: "Whether the High Court erred in holding that a litigant owes no legal duty to come to court with a true case and true evidence.",
        provisions: ["Code of Civil Procedure, 1908"],
      },
    ],
    provisions: [
      {
        label: "Code of Civil Procedure, 1908",
        note: "Framework for the decree under challenge.",
      },
      {
        label: "Fraud vitiates all judicial acts",
        note: "General principle applied by the Court; a decree so obtained is non est.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "A party who obtains a decree by withholding a document he himself executed commits fraud on the court and on his opponent.",
        "A judgment so obtained is a nullity and can be challenged even in collateral proceedings.",
        "The duty to disclose relevant documents executed by a litigant is a condition of invoking the court's jurisdiction.",
      ],
      respondent: [
        "The alleged suppression was not pleaded or proved in the manner required, and the partition suit was decided on the pleadings as framed.",
        "The High Court's reversal was based on the record, and a collateral attack on the preliminary decree is impermissible.",
        "Issues concluded in earlier proceedings cannot be reopened at the stage of drawing up the final decree.",
      ],
    },
    holding:
      "A judgment or decree obtained by playing fraud on the court is a nullity and non est in the eyes of law, and can be challenged in any court, even in collateral proceedings. A litigant approaching the court must come with clean hands and is bound to produce all documents executed by him that are relevant.",
    reasoning: [
      "Withholding a vital document to gain an advantage over the opposite party amounts to fraud on the court as well as on the opposite party.",
    ],
    outcome:
      "Appeal allowed; the High Court's judgment was set aside and the trial court's order was restored, with costs awarded to the appellants.",
    significance:
      "Leading authority for the proposition that fraud vitiates all judicial acts and that decrees obtained by fraud are nullities.",
    estimatedMinutes: 15,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1151521"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Judgment dated 27 October 1993; reported as AIR 1994 SC 853. No constitutional provision was in issue — this is a pure civil/fraud matter.",
    },
    hideJudgmentByDefault: true,
    tags: ["fraud", "nullity", "clean hands", "civil procedure"],
  },

  {
    slug: "satyabrata-ghose-v-mugneeram-bangur",
    title: "Satyabrata Ghose v. Mugneeram Bangur & Co.",
    shortTitle: "Satyabrata Ghose v. Mugneeram Bangur",
    citation: "AIR 1954 SC 44",
    citations: { air: "AIR 1954 SC 44", scr: "1954 SCR 310" },
    year: 1953,
    judgmentDate: "1953-11-16",
    court: "Supreme Court of India",
    primaryCategory: "Contract Law",
    categories: ["Contract Law", "Civil Law"],
    difficulty: "Beginner",
    bench: {
      strength: 3,
      judges: ["B.K. Mukherjea", "Vivian Bose", "Natwarlal H. Bhagwati"],
      presiding: "B.K. Mukherjea",
    },
    summary:
      "The leading Indian authority holding that frustration of contract is governed entirely by Section 56 of the Indian Contract Act, not by the English common-law doctrine.",
    materialFacts: [
      "In 1940, as part of a development scheme for a large tract of land, the defendant company agreed to sell a plot to the plaintiff's predecessor and undertook to construct roads and drains, conveyance to follow on payment of the balance.",
      "In 1941 a considerable portion of the area was requisitioned by the Government for military purposes.",
      "The company wrote that road construction could not be taken up for an indefinite period and asked the buyer to treat the agreement as cancelled.",
      "The High Court held the contract had been frustrated; the Supreme Court disagreed.",
    ],
    parties: {
      petitioner: "Satyabrata Ghose",
      respondent: "Mugneeram Bangur & Co.",
    },
    proceduralPosture: "Appeal against the judgment and decree of the Calcutta High Court.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the English doctrine of frustration applies in India or whether the matter is governed by Section 56 of the Indian Contract Act.",
        provisions: ["Section 56, Indian Contract Act, 1872"],
      },
      {
        id: "issue-2",
        text: "Whether on the facts the agreement was frustrated by the wartime requisition.",
        provisions: ["Section 56, Indian Contract Act, 1872", "Section 32, Indian Contract Act, 1872"],
      },
    ],
    provisions: [
      {
        label: "Section 56, Indian Contract Act, 1872",
        note: "Agreement to do an impossible act is void; a rule of positive law.",
      },
      {
        label: "Section 32, Indian Contract Act, 1872",
        note: "Contingent contracts, referred to in the reasoning.",
      },
      {
        label: "Defence of India Act and Rules",
        note: "Source of the wartime requisition.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "Section 56 is a rule of positive law in India and is not confined to physical impossibility; the commercial purpose of the agreement stands defeated.",
        "The requisition of the land for an indefinite period uprooted the foundation of the contract, so performance became impossible.",
        "English decisions on frustration are of persuasive value only and cannot displace the statutory test.",
      ],
      respondent: [
        "The requisition was temporary and did not destroy the subject matter of the contract; the scheme survived and the obligation to convey remained.",
        "Section 56 applies where performance becomes impossible or unlawful, not where it becomes more onerous or delayed.",
        "The company's own letter inviting cancellation cannot convert a subsisting contract into a frustrated one.",
      ],
    },
    holding:
      "The doctrine of frustration in India is an aspect of discharge by supervening impossibility and is governed entirely by Section 56 of the Indian Contract Act, which lays down a rule of positive law and is not confined to cases of physical impossibility; English decisions have only persuasive value. On the facts, the temporary wartime requisition did not uproot the foundation of the agreement or defeat its commercial object, and the contract was not frustrated.",
    reasoning: [
      "Appeal allowed and the judgment and decree of the Calcutta High Court were set aside, restoring those of the courts below.",
    ],
    outcome: "Appeal allowed; contract held not frustrated; costs to the plaintiff.",
    significance:
      "Leading Indian authority on the doctrine of frustration under Section 56 of the Contract Act.",
    estimatedMinutes: 15,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1214064"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Judgment dated 16 November 1953, reported as AIR 1954 SC 44. No SCC citation exists; that reporter series began in 1969.",
    },
    hideJudgmentByDefault: true,
    tags: ["frustration", "Section 56", "impossibility", "contract"],
  },

  {
    slug: "mohd-ahmed-khan-v-shah-bano-begum",
    title: "Mohd. Ahmed Khan v. Shah Bano Begum",
    shortTitle: "Shah Bano Begum case",
    citation: "AIR 1985 SC 945",
    citations: {
      air: "AIR 1985 SC 945",
      scr: "1985 SCR (3) 844",
      scc: "1985 (2) SCC 556",
    },
    year: 1985,
    judgmentDate: "1985-04-23",
    court: "Supreme Court of India",
    primaryCategory: "Family Law",
    categories: ["Family Law", "Constitutional Law", "Human Rights"],
    difficulty: "Intermediate",
    bench: {
      strength: 5,
      judges: [
        "Y.V. Chandrachud (CJ)",
        "Ranganath Misra",
        "D.A. Desai",
        "O. Chinnappa Reddy",
        "E.S. Venkataramiah",
      ],
      presiding: "Y.V. Chandrachud (CJ)",
    },
    summary:
      "The Court held that Section 125 CrPC applies to all citizens irrespective of religion, including a divorced Muslim woman, and that mahr is not a sum payable on divorce.",
    materialFacts: [
      "Shah Bano, a Muslim woman married to Mohammed Ahmed Khan, an advocate, was divorced by him and applied for maintenance under Section 125 CrPC for herself and her children.",
      "A two-judge bench referred the matter to a larger bench in view of earlier decisions holding that Section 125 applies to Muslims.",
      "A five-judge bench heard the matter with the All India Muslim Personal Law Board and Jamiat Ulema-e-Hind as interveners.",
    ],
    parties: {
      petitioner: "Mohd. Ahmed Khan",
      respondent: "Shah Bano Begum",
    },
    proceduralPosture: "Appeal before a five-judge bench of the Supreme Court.",
    issues: [
      {
        id: "issue-1",
        text: "Whether a divorced Muslim woman ceases to be a 'wife' for the purposes of Section 125 CrPC on pronouncement of talaq and expiry of the iddat period.",
        provisions: ["Section 125 CrPC", "Muslim personal law"],
      },
      {
        id: "issue-2",
        text: "Whether Section 125 CrPC applies to Muslims despite their personal law, and whether there is any conflict with it.",
        provisions: ["Section 125 CrPC", "Article 44", "Shariat Act, 1937"],
      },
      {
        id: "issue-3",
        text: "Whether Section 127(3)(b) CrPC bars maintenance where mahr has been paid.",
        provisions: ["Section 127(3)(b) CrPC"],
      },
    ],
    provisions: [
      { label: "Section 125, CrPC, 1973", note: "Order for maintenance of wife, children and parents." },
      { label: "Section 127(3)(b), CrPC, 1973", note: "Cancellation where a sum is payable on divorce." },
      { label: "Article 44", note: "Directive Principle on a uniform civil code; discussed in the judgment." },
      { label: "Muslim personal law", note: "Personal law relied on by the appellant." },
    ],
    argumentFraming: {
      petitioner: [
        "On pronouncement of talaq the parties cease to be husband and wife, so Section 125 has no application to a divorced Muslim woman.",
        "The obligation to maintain is governed by personal law, and mahr paid on divorce discharges it within the meaning of Section 127(3)(b).",
        "Applying a secular maintenance provision to Muslims would amount to interfering with personal law protected by the Constitution.",
      ],
      respondent: [
        "Section 125 CrPC is a secular provision of general application enacted to provide a quick, summary remedy irrespective of religion.",
        "A divorced woman unable to maintain herself remains within the protection of Section 125, whose object is the prevention of destitution.",
        "Mahr is not a 'sum payable on divorce' and does not discharge the statutory obligation.",
      ],
    },
    holding:
      "Section 125 CrPC is a secular provision of general application enacted to provide a quick, summary remedy, and a divorced Muslim woman who cannot maintain herself remains a 'wife' entitled to maintenance irrespective of her personal law. Mahr is not a 'sum payable on divorce' within Section 127(3)(b). The Court also observed that Article 44 had remained a dead letter.",
    reasoning: [
      "The Court emphasised the preventive and destitution-focused purpose of Section 125.",
      "The judgment triggered a nationwide debate on the uniform civil code and led to the Muslim Women (Protection of Rights on Divorce) Act, 1986.",
    ],
    outcome:
      "Appeal dismissed; the High Court's award of maintenance under Section 125 CrPC was confirmed.",
    significance:
      "Landmark judgment on the maintenance rights of divorced Muslim women, followed by significant legislative and public debate.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("823221"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Article 44 is discussed in the judgment; the operative holding rests on Sections 125 and 127 CrPC.",
    },
    hideJudgmentByDefault: true,
    tags: ["maintenance", "Section 125 CrPC", "personal law", "Article 44"],
  },

  {
    slug: "l-chandra-kumar-v-union-of-india",
    title: "L. Chandra Kumar v. Union of India",
    shortTitle: "L. Chandra Kumar v. Union of India",
    citation: "AIR 1997 SC 1125",
    citations: {
      air: "AIR 1997 SC 1125",
      scr: "1997 (2) SCR 1186",
      scc: "1997 (3) SCC 261",
    },
    year: 1997,
    judgmentDate: "1997-03-18",
    court: "Supreme Court of India",
    primaryCategory: "Administrative Law",
    categories: ["Administrative Law", "Constitutional Law", "Labour Law"],
    difficulty: "Advanced",
    bench: {
      strength: 7,
      judges: [
        "A.M. Ahmadi (CJ)",
        "M.M. Punchhi",
        "K. Ramaswamy",
        "S.P. Bharucha",
        "S. Saghir Ahmad",
        "K. Venkataswami",
        "K.T. Thomas",
      ],
      presiding: "A.M. Ahmadi (CJ)",
    },
    summary:
      "Judicial review under Articles 226/227 and 32 was held to be part of the basic structure; the ouster clauses in Articles 323A and 323B were struck down.",
    materialFacts: [
      "A batch of special leave petitions, civil appeals and writ petitions raised questions about the exclusion of High Court and Supreme Court jurisdiction by Articles 323A and 323B.",
      "The reference arose after a Division Bench doubted the correctness of S.P. Sampath Kumar v. Union of India, and from conflicting decisions of High Courts and tribunals.",
      "A seven-judge bench heard the matter.",
    ],
    parties: {
      petitioner: "L. Chandra Kumar",
      respondent: "Union of India",
    },
    proceduralPosture:
      "Batch of matters referred to a seven-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether Article 323A(2)(d) and Article 323B(3)(d), by excluding the jurisdiction of all courts except the Supreme Court under Article 136, run counter to the power of judicial review under Articles 226/227 and Article 32.",
        provisions: ["Article 323A", "Article 323B", "Article 226", "Article 227", "Article 32", "Article 136"],
      },
      {
        id: "issue-2",
        text: "Whether tribunals constituted under Articles 323A or 323B are competent to test the constitutional validity of a statutory provision or rule.",
        provisions: ["Article 323A", "Article 323B"],
      },
      {
        id: "issue-3",
        text: "Whether the tribunals as they are functioning are effective substitutes for the High Courts in discharging the power of judicial review.",
        provisions: ["Article 226", "Article 227", "Administrative Tribunals Act, 1985"],
      },
    ],
    provisions: [
      { label: "Article 226", note: "High Court writ jurisdiction." },
      { label: "Article 32", note: "Supreme Court writ jurisdiction." },
      { label: "Article 323A(2)(d) and 323B(3)(d)", note: "Ouster clauses, struck down to the extent indicated." },
      { label: "Administrative Tribunals Act, 1985", note: "Sections 5(2), 5(6), 14 and 28 were in issue." },
    ],
    argumentFraming: {
      petitioner: [
        "Judicial review is part of the basic structure, and Article 323A(2)(d) purports to exclude it entirely.",
        "Tribunals have neither the institutional independence nor the jurisdiction to test the constitutional validity of statutes.",
        "A statutory alternative must be an effective substitute for the High Court's jurisdiction before it can displace it.",
      ],
      respondent: [
        "Articles 323A and 323B were inserted by constitutional amendment and expressly permit the exclusion of other courts' jurisdiction.",
        "Expert tribunals reduce arrears and provide speedy, specialised adjudication in service and other matters.",
        "The Supreme Court's jurisdiction under Articles 32 and 136 is preserved, so judicial review is not ousted in substance.",
      ],
    },
    holding:
      "Judicial review under Articles 226/227 and Article 32 is part of the basic structure and cannot be ousted; Clause 2(d) of Article 323A and Clause 3(d) of Article 323B were struck down to that extent. Tribunals are competent to test the constitutional validity of statutes and rules, but their orders are subject to scrutiny before a Division Bench of the High Court under Articles 226/227, while the Supreme Court's jurisdiction under Articles 32 and 136 remains intact.",
    reasoning: [
      "The Court considered whether the tribunals, as they were functioning, could be regarded as effective substitutes for the High Courts.",
      "The judgment preserved High Court supervisory review over tribunal decisions.",
    ],
    outcome:
      "Article 323A(2)(d) and Article 323B(3)(d) struck down as unconstitutional; directions issued placing tribunal decisions under the judicial review of a Division Bench of the High Court.",
    significance:
      "Leading authority on tribunals and judicial review in India, holding that judicial review is part of the basic structure.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("1152518"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "The SCR citation comes from the retrieved judgment's header and was not cross-checked. The source's bench field lists four names while the printed bench lists seven.",
    },
    hideJudgmentByDefault: true,
    tags: ["tribunals", "judicial review", "basic structure", "Administrative Tribunals Act"],
  },

  {
    slug: "novartis-ag-v-union-of-india",
    title: "Novartis AG v. Union of India & Ors.",
    shortTitle: "Novartis AG v. Union of India",
    citation: "AIR 2013 SC 1311",
    citations: { air: "AIR 2013 SC 1311", scc: "(2013) 6 SCC 1" },
    year: 2013,
    judgmentDate: "2013-04-01",
    court: "Supreme Court of India",
    primaryCategory: "Intellectual Property Law",
    categories: ["Intellectual Property Law", "Constitutional Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 2,
      judges: ["Aftab Alam", "Ranjana Prakash Desai"],
      presiding: "Aftab Alam",
    },
    summary:
      "Section 3(d) of the Patents Act was upheld and applied so that a new form of a known substance requires demonstrated enhanced therapeutic efficacy to be patentable.",
    materialFacts: [
      "Novartis filed an Indian patent application in 1998 for the beta crystalline form of imatinib mesylate, the active substance in its anti-cancer drug marketed as Glivec.",
      "The Assistant Controller of Patents rejected the application and the Intellectual Property Appellate Board affirmed the rejection in 2009, holding the product was not patentable under Section 3(d).",
      "Novartis challenged the rejection before the Supreme Court by special leave petition.",
    ],
    parties: { petitioner: "Novartis AG", respondent: "Union of India & Ors." },
    proceduralPosture:
      "Special leave petition against the decision of the Intellectual Property Appellate Board; connected matters were heard together.",
    issues: [
      {
        id: "issue-1",
        text: "What is the true import of Section 3(d) of the Patents Act, 1970 and how does it inter-play with clauses (j) and (ja) of Section 2(1)?",
        provisions: ["Section 3(d) Patents Act", "Section 2(1)(j) Patents Act", "Section 2(1)(ja) Patents Act"],
      },
      {
        id: "issue-2",
        text: "Whether the claimed beta crystalline form of imatinib mesylate qualifies as an invention involving technical advance and not obvious to a person skilled in the art.",
        provisions: ["Section 2(1)(ja) Patents Act"],
      },
      {
        id: "issue-3",
        text: "Whether patentability can still be denied under Section 3(d) even if the subject matter qualifies as an invention.",
        provisions: ["Section 3(d) Patents Act"],
      },
      {
        id: "issue-4",
        text: "Whether Section 3(d) is constitutionally valid.",
        provisions: ["Article 14", "TRIPS Agreement"],
      },
    ],
    provisions: [
      { label: "Section 3(d), Patents Act, 1970", note: "What are not inventions: new forms of known substances." },
      { label: "Section 2(1)(j) and 2(1)(ja)", note: "Definitions of invention and inventive step." },
      { label: "Article 14", note: "Ground of the constitutional challenge to Section 3(d)." },
      { label: "TRIPS Agreement", note: "Compliance arguments raised and rejected." },
    ],
    argumentFraming: {
      petitioner: [
        "The beta crystalline form exhibits improved bioavailability and stability, which is a technical advance over the known substance.",
        "Section 3(d) must be read consistently with the definition of invention, and a narrow reading would place India in breach of TRIPS obligations.",
        "Section 3(d) is vague and arbitrary in treating pharmaceutical inventions differently, offending Article 14.",
      ],
      respondent: [
        "The new form shows no significantly enhanced therapeutic efficacy over the known substance, so Section 3(d) bars patentability.",
        "Section 3(d) is a deliberate public-health safeguard against evergreening and falls within India's legislative margin.",
        "The provision applies only to new forms of known substances and applies equally to all applicants, and so is not discriminatory.",
      ],
    },
    holding:
      "Section 3(d) sets a higher threshold for patenting new forms of known pharmaceutical substances: the new form must demonstrate enhanced therapeutic efficacy. On the evidence, the beta crystalline form of imatinib mesylate did not show significantly enhanced efficacy over the known substance, so it fell outside patentability. The Court upheld the constitutional validity of Section 3(d) and rejected the argument that it breached India's TRIPS obligations.",
    reasoning: [
      "The Court's reading of Section 3(d) tightened the 'evergreening' bar for marginally modified known drugs.",
    ],
    outcome: "Appeal dismissed; the rejection of Novartis's patent application was upheld.",
    significance:
      "A landmark ruling on access to medicines, affirming India's ability to deny patents for marginally modified known drugs.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("165776436"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "No separate SCR citation was located. Connected matters (Natco Pharma Ltd. and Cancer Patients Aid Association) were heard together.",
    },
    hideJudgmentByDefault: true,
    tags: ["patent", "Section 3(d)", "evergreening", "access to medicines"],
  },

  {
    slug: "bandhua-mukti-morcha-v-union-of-india",
    title: "Bandhua Mukti Morcha v. Union of India & Ors.",
    shortTitle: "Bandhua Mukti Morcha v. Union of India",
    citation: "AIR 1984 SC 802",
    citations: {
      air: "AIR 1984 SC 802",
      scr: "1984 SCR (2) 67",
      scc: "1984 SCC (3) 161",
    },
    year: 1983,
    judgmentDate: "1983-12-16",
    court: "Supreme Court of India",
    primaryCategory: "Human Rights",
    categories: ["Human Rights", "Labour Law", "Constitutional Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 3,
      judges: ["P.N. Bhagwati", "R.S. Pathak", "Amarendra Nath Sen"],
      presiding: "P.N. Bhagwati",
    },
    summary:
      "A letter to a judge was treated as a writ petition; the Court held that a labourer shown to be a forced labourer is presumed to be a bonded labourer and issued rehabilitation directions.",
    materialFacts: [
      "The petitioner organisation, dedicated to releasing bonded labourers, sent a letter to Justice P.N. Bhagwati alleging that a large number of labourers were working in Faridabad stone quarries under inhuman conditions, many as bonded labourers.",
      "The Court treated the letter as a writ petition under Article 32 and appointed a commission to investigate the allegations.",
      "The commission's report formed the basis of the Court's directions.",
    ],
    parties: {
      petitioner: "Bandhua Mukti Morcha",
      respondent: "Union of India & Ors.",
    },
    proceduralPosture:
      "Letter treated as a writ petition under Article 32; fact-finding commission appointed.",
    issues: [
      {
        id: "issue-1",
        text: "Whether a letter addressed to a Judge on behalf of socially and economically weaker sections can be treated as a writ petition.",
        provisions: ["Article 32"],
      },
      {
        id: "issue-2",
        text: "Whether the Supreme Court can appoint commissions to enquire into the complaint and rely on the commissioner's report.",
        provisions: ["Article 32"],
      },
      {
        id: "issue-3",
        text: "Whether the workers were bonded labourers.",
        provisions: ["Article 23", "Bonded Labour System (Abolition) Act, 1976"],
      },
      {
        id: "issue-4",
        text: "Whether Article 21 read with the Directive Principles requires the State to release and rehabilitate bonded labourers.",
        provisions: ["Article 21", "Article 23", "Directive Principles"],
      },
    ],
    provisions: [
      { label: "Article 32", note: "Writ jurisdiction; epistolary jurisdiction recognised." },
      { label: "Article 21", note: "Right to live with dignity, including freedom from exploitation." },
      { label: "Article 23", note: "Prohibition of traffic in human beings and forced labour." },
      {
        label: "Bonded Labour System (Abolition) Act, 1976",
        note: "Central statute whose enforcement was directed.",
      },
      {
        label: "Inter-State Migrant Workmen Act, 1979 and Contract Labour Act, 1970",
        note: "Welfare statutes relied upon by the Court.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "Article 21 read with the Directive Principles imposes positive welfare duties on the State, and the right to live with dignity includes freedom from exploitation.",
        "Where a labourer is shown to be a forced labourer, a presumption arises that he is a bonded labourer unless the employer or the State proves otherwise.",
        "The State's failure to enforce welfare legislation deprives the workers of their constitutional guarantees and justifies relief under Article 32.",
      ],
      respondent: [
        "The allegations rest on a letter and unverified statements; disputed questions of fact should be tried on evidence before the appropriate forum.",
        "The labourers are engaged under contracts with the contractors concerned, and the State has no liability for the terms of those contracts.",
        "Welfare legislation is being implemented and any defaults relate to individual establishments.",
      ],
    },
    holding:
      "Article 21's right to live with dignity, read with the Directive Principles, includes freedom from exploitation and imposes positive welfare duties on the State. Bonded labour is a form of forced labour, and where a labourer is shown to be a forced labourer a presumption arises that they are a bonded labourer unless the employer or the State proves otherwise. The Court held it could entertain such public interest letters, appoint fact-finding commissions and enforce social welfare legislation.",
    reasoning: [
      "The judgment established epistolary jurisdiction as a mode of access to the Supreme Court for the socially and economically weaker sections.",
    ],
    outcome:
      "Writ petition allowed and disposed of with directions to the Central and State Governments for identification, release and rehabilitation of bonded labourers.",
    significance:
      "A foundational public interest litigation judgment establishing epistolary jurisdiction, court-appointed commissions and a pro-labourer presumption in bonded-labour cases.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("595099"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Judgment delivered 16 December 1983, conventionally reported as 1984. The operative order was truncated on the retrieved page; the outcome is stated from the reproduced headnote and reported directions.",
    },
    hideJudgmentByDefault: true,
    tags: ["bonded labour", "epistolary jurisdiction", "Article 21", "PIL"],
  },

  {
    slug: "sr-bommai-v-union-of-india",
    title: "S.R. Bommai v. Union of India",
    shortTitle: "S.R. Bommai v. Union of India",
    citation: "AIR 1994 SC 1918",
    citations: {
      air: "AIR 1994 SC 1918",
      scr: "[1994] 2 SCR 644",
      scc: "(1994) 3 SCC 1",
    },
    year: 1994,
    judgmentDate: "1994-03-11",
    court: "Supreme Court of India",
    primaryCategory: "Constitutional Law",
    categories: ["Constitutional Law", "Administrative Law"],
    difficulty: "Advanced",
    bench: {
      strength: 9,
      judges: [
        "S. Ratnavel Pandian",
        "A.M. Ahmadi",
        "Kuldip Singh",
        "J.S. Verma",
        "P.B. Sawant",
        "K. Ramaswamy",
        "S.C. Agrawal",
        "Yogeshwar Dayal",
        "B.P. Jeevan Reddy",
      ],
    },
    summary:
      "Article 356 was held to be justiciable and to be used sparingly; the dismissal of the Karnataka government was held unconstitutional because it was not allowed to prove its majority.",
    materialFacts: [
      "The Janata Dal government in Karnataka led by S.R. Bommai was dismissed and President's Rule imposed on 21 April 1989 after the Governor reported loss of majority following letters withdrawing support, which some legislators later disputed.",
      "Bommai challenged the proclamation, and the Court heard his case together with challenges to proclamations in Meghalaya, Nagaland, Madhya Pradesh, Rajasthan and Himachal Pradesh.",
    ],
    parties: { petitioner: "S.R. Bommai", respondent: "Union of India" },
    proceduralPosture:
      "Writ petitions heard together by a nine-judge Constitution Bench.",
    issues: [
      {
        id: "issue-1",
        text: "Is the President's Proclamation under Article 356(1) subject to judicial review, and if so, what is the scope of that review?",
        provisions: ["Article 356", "Article 32"],
      },
      {
        id: "issue-2",
        text: "What are the permissible limits on invoking Article 356?",
        provisions: ["Article 356", "Article 355"],
      },
      {
        id: "issue-3",
        text: "Can a State Legislative Assembly be dissolved before Parliament approves the Proclamation?",
        provisions: ["Article 356", "Article 357"],
      },
      {
        id: "issue-4",
        text: "Can a State Government be dismissed for acting against the secular character of the Constitution?",
        provisions: ["Article 356", "secularism as a basic feature"],
      },
    ],
    provisions: [
      { label: "Article 356", note: "President's rule on failure of constitutional machinery." },
      { label: "Article 355", note: "Duty of the Union to protect States." },
      { label: "Article 74(2)", note: "Council of Ministers' advice; considered in the judgment." },
      { label: "Article 163", note: "Governor's discretion; considered in the judgment." },
    ],
    argumentFraming: {
      petitioner: [
        "The Governor's report was based on letters of withdrawal that were disputed, and the Chief Minister was denied the opportunity to prove his majority on the floor of the House.",
        "Article 356 is an emergency provision to be used sparingly, and its invocation is justiciable on the material available to the President.",
        "Dissolving the Assembly before Parliamentary approval forecloses the only remedy the Constitution provides.",
      ],
      respondent: [
        "Article 356(1) speaks of the President's satisfaction, and the sufficiency of material is not a matter for judicial review.",
        "The Governor's subjective satisfaction was based on a report that a majority no longer supported the government, and the Court cannot re-evaluate that assessment.",
        "The proclamation was laid before Parliament and received approval, which validates the action.",
      ],
    },
    holding:
      "A Proclamation under Article 356(1) is justiciable, at least to examine whether the conditions precedent existed and whether relevant material supported the President's satisfaction. Article 356 must be used sparingly and only where constitutional government in the State has become impossible. The Assembly cannot be dissolved before both Houses of Parliament approve the Proclamation, and secularism is a basic feature of the Constitution. On the facts, the dismissal of Bommai's Karnataka government was unconstitutional because he was not allowed to prove his majority on the floor.",
    reasoning: [
      "The judgment laid down guidelines for the exercise of the power under Article 356.",
      "Secularism was treated as part of the basic structure and therefore a legitimate ground for Union intervention.",
    ],
    outcome:
      "Bommai's writ petition allowed, the dismissal of the Karnataka government held unconstitutional; some other proclamations upheld or not interfered with.",
    significance:
      "A landmark federalism judgment that curbed the political misuse of Article 356 by making it justiciable.",
    estimatedMinutes: 25,
    roles: ["petitioner", "respondent"],
    sources: [
      {
        label: "Indian Kanoon judgment (Bommai)",
        url: IK("60799"),
        kind: "judgment",
      },
      {
        label: "Indian Kanoon judgment (full bench)",
        url: IK("141126788"),
        kind: "database",
      },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Bench lists diverge across sources: the first retrieved page lists 8 judges while another gives 9 including J.S. Verma. No sitting Chief Justice sat on the bench. The SCR citation comes from a secondary source.",
    },
    hideJudgmentByDefault: true,
    tags: ["Article 356", "President's rule", "federalism", "secularism"],
  },

  {
    slug: "tata-consultancy-services-v-state-of-andhra-pradesh",
    title: "Tata Consultancy Services v. State of Andhra Pradesh",
    shortTitle: "Tata Consultancy Services v. State of A.P.",
    citation: "AIR 2005 SC 371",
    citations: { air: "AIR 2005 SC 371", scc: "(2005) 1 SCC 308" },
    year: 2004,
    judgmentDate: "2004-11-05",
    court: "Supreme Court of India",
    primaryCategory: "Corporate Law",
    categories: ["Corporate Law", "Contract Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 5,
      judges: [
        "N. Santosh Hegde",
        "S.N. Variava",
        "B.P. Singh",
        "H.K. Sema",
        "S.B. Sinha",
      ],
      presiding: "S.N. Variava",
    },
    summary:
      "Off-the-shelf computer software was held to be 'goods' for the purposes of sales tax, with the medium itself being a marketable commodity.",
    materialFacts: [
      "The appellants provided consultancy services and also sold off-the-shelf ('canned') software packages as sub-licensees, while separately loading custom-made software on customers' computers.",
      "The Commercial Tax Officer, Hyderabad treated the canned software as 'goods' and levied sales tax under the Andhra Pradesh General Sales Tax Act, 1957.",
      "Appeals failed before the Appellate Deputy Commissioner, the Sales Tax Appellate Tribunal (1 April 1996) and the Andhra Pradesh High Court (12 December 1996).",
    ],
    parties: {
      petitioner: "Tata Consultancy Services",
      respondent: "State of Andhra Pradesh",
    },
    proceduralPosture: "Civil appeals before a five-judge bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether intellectual property contained in floppies, disks or CD-ROMs is 'goods' within the meaning of the Andhra Pradesh General Sales Tax Act, 1957.",
        provisions: ["AP General Sales Tax Act, 1957", "Article 366(12)"],
      },
      {
        id: "issue-2",
        text: "Whether off-the-shelf ('canned') computer software marketed by the appellants constitutes 'goods' assessable to sales tax.",
        provisions: ["AP General Sales Tax Act, 1957"],
      },
    ],
    provisions: [
      { label: "Article 366(12)", note: "Definition of 'goods' for constitutional purposes." },
      { label: "AP General Sales Tax Act, 1957", note: "Definition of 'goods' in the State legislation." },
      { label: "Sale of Goods Act", note: "Framework for the meaning of sale." },
    ],
    argumentFraming: {
      petitioner: [
        "What is transferred is a licence to use intellectual property, not tangible property, and sales tax attaches only to tangible goods.",
        "The medium is incidental to the software; the sale is of a copyright-embedded product and therefore outside the taxing entry.",
        "Levying sales tax on software licenses amounts to taxing an intangible and unenforceable category.",
      ],
      respondent: [
        "The statutory definition of 'goods' is wide and extends to all kinds of movable property, whether tangible or intangible.",
        "Canned software is marketable and capable of being bought, sold, transferred, stored and possessed, and the medium is itself a marketable commodity.",
        "The transaction is a sale of a commodity and falls within the plain language of the taxing statute.",
      ],
    },
    holding:
      "The definition of 'goods' is wide, covering all kinds of movable property and including materials, articles and commodities; 'goods' may be tangible or intangible. Canned software is marketable and capable of being bought, sold, transferred, stored and possessed, and the medium is itself a marketable commodity, so it is 'goods' exigible to sales tax. Copyright considerations and the intangible nature of the programme do not remove it from the definition of 'goods' for sales tax purposes.",
    reasoning: [
      "Justice S.B. Sinha concurred separately; the main judgment was delivered by Justice S.N. Variava for himself and three other judges.",
    ],
    outcome: "Appeals dismissed; the software was held to be 'goods' and liable to sales tax.",
    significance:
      "A leading authority holding that computer software is 'goods' for sales tax, broadly interpreting 'goods' to include intangible property.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      {
        label: "Indian Kanoon judgment (Variava J)",
        url: IK("57771416"),
        kind: "judgment",
      },
      { label: "Indian Kanoon judgment (Sinha J)", url: IK("153638"), kind: "database" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Bench composition is listed inconsistently across sources (one, four and five judges). The five-judge composition is the best supported reading. No SCR citation was cleanly verified.",
    },
    hideJudgmentByDefault: true,
    tags: ["goods", "sales tax", "software", "intangible property"],
  },

  {
    slug: "olga-tellis-v-bombay-municipal-corporation",
    title: "Olga Tellis & Ors. v. Bombay Municipal Corporation & Ors.",
    shortTitle: "Olga Tellis v. Bombay Municipal Corporation",
    citation: "AIR 1986 SC 180",
    citations: {
      air: "AIR 1986 SC 180",
      scr: "1985 SCR Supl. (2) 51",
      scc: "1985 SCC (3) 545",
    },
    year: 1985,
    judgmentDate: "1985-07-10",
    court: "Supreme Court of India",
    primaryCategory: "Human Rights",
    categories: ["Human Rights", "Constitutional Law", "Administrative Law"],
    difficulty: "Intermediate",
    bench: {
      strength: 5,
      judges: [
        "Y.V. Chandrachud (CJ)",
        "Syed Murtaza Fazalali",
        "V.D. Tulzapurkar",
        "O. Chinnappa Reddy",
        "A. Varadarajan",
      ],
      presiding: "Y.V. Chandrachud (CJ)",
    },
    summary:
      "The right to livelihood was held to be an integral facet of Article 21, though the eviction of pavement dwellers was upheld as lawful.",
    materialFacts: [
      "Pavement and slum dwellers in Bombay, whose dwellings the State of Maharashtra and the Bombay Municipal Corporation decided to demolish and remove in 1981, filed writ petitions under Article 32.",
      "Some huts had already been demolished under Section 314 of the Bombay Municipal Corporation Act, 1888.",
      "The petitioners sought protection and alternative accommodation.",
    ],
    parties: {
      petitioner: "Olga Tellis & Ors.",
      respondent: "Bombay Municipal Corporation & Ors.",
    },
    proceduralPosture: "Writ petitions under Article 32 before a five-judge bench.",
    issues: [
      {
        id: "issue-1",
        text: "Whether the right to life under Article 21 includes the right to livelihood.",
        provisions: ["Article 21"],
      },
      {
        id: "issue-2",
        text: "Whether the decision to evict pavement and slum dwellers violated Articles 19(1)(e), 19(1)(g) and 21.",
        provisions: ["Article 19(1)(e)", "Article 19(1)(g)", "Article 21"],
      },
      {
        id: "issue-3",
        text: "Whether Section 314 of the Bombay Municipal Corporation Act, 1888 (removal of encroachments without prior notice) is arbitrary and unconstitutional.",
        provisions: ["Bombay Municipal Corporation Act, 1888, ss. 312-314"],
      },
      {
        id: "issue-4",
        text: "Whether the petitioners were estopped by their earlier concession or undertaking in the High Court.",
        provisions: ["Article 32"],
      },
    ],
    provisions: [
      { label: "Article 21", note: "Right to life, held to include the right to livelihood." },
      { label: "Article 19(1)(e) and 19(1)(g)", note: "Residence and occupation." },
      {
        label: "Bombay Municipal Corporation Act, 1888, ss. 312-314",
        note: "Removal of encroachments; Section 314 was in issue.",
      },
    ],
    argumentFraming: {
      petitioner: [
        "The right to life is meaningless without the means of living, so the right to livelihood is an integral facet of Article 21.",
        "Deprivation of a pavement dweller's shelter destroys the ability to earn and therefore requires a fair and just procedure.",
        "Section 314 permitting removal of encroachments without notice is arbitrary and confers unguided power.",
      ],
      respondent: [
        "No person has a fundamental right to encroach on footpaths, pavements or other public property.",
        "Section 314 is a valid provision for removing encroachments and is neither arbitrary nor unreasonable.",
        "The petitioners are estopped by the concession made before the High Court.",
      ],
    },
    holding:
      "The right to life under Article 21 is wide and includes the right to livelihood, because a person cannot live without the means of living; such deprivation must follow a fair and just procedure. However, no person has a fundamental right to encroach on footpaths, pavements or public property, and Section 314 of the Bombay Municipal Corporation Act, 1888 was held not unreasonable. Accordingly the evictions were lawful, but the Court directed that slums not be removed until 31 October 1985 and that rehabilitation schemes be pursued.",
    reasoning: [
      "The judgment became a leading authority on socio-economic rights under Article 21.",
    ],
    outcome:
      "Writ petitions disposed of: eviction upheld as lawful, with directions deferring removal of slums until after the monsoon season and urging rehabilitation.",
    significance:
      "Established that the right to livelihood is an integral facet of Article 21.",
    estimatedMinutes: 20,
    roles: ["petitioner", "respondent"],
    sources: [
      { label: "Indian Kanoon judgment", url: IK("709776"), kind: "judgment" },
    ],
    verification: {
      status: "verified",
      checkedOn: CHECKED_ON,
      notes:
        "Judgment delivered 10 July 1985 and reported as AIR 1986 SC 180.",
    },
    hideJudgmentByDefault: true,
    tags: ["right to livelihood", "Article 21", "eviction", "socio-economic rights"],
  },
];

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */

export const CASES_BY_SLUG = new Map(CASES.map((c) => [c.slug, c]));

export function getCase(slug: string): MootCase | undefined {
  return CASES_BY_SLUG.get(slug);
}

export function requireCase(slug: string): MootCase {
  const found = CASES_BY_SLUG.get(slug);
  if (!found) throw new Error(`Unknown case slug: ${slug}`);
  return found;
}

export interface CaseFilters {
  query?: string;
  categories?: CaseCategory[];
  difficulties?: Difficulty[];
  yearFrom?: number;
  yearTo?: number;
  sort?: "relevance" | "year-desc" | "year-asc" | "title";
}

function haystack(c: MootCase): string {
  return [
    c.title,
    c.shortTitle,
    c.citation,
    c.year,
    c.primaryCategory,
    c.categories.join(" "),
    c.summary,
    c.tags.join(" "),
    c.issues.map((i) => i.text).join(" "),
    c.provisions.map((p) => p.label).join(" "),
    c.holding,
  ]
    .join(" ")
    .toLowerCase();
}

export function searchCases(filters: CaseFilters = {}): MootCase[] {
  const q = (filters.query ?? "").trim().toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);

  let out = CASES.filter((c) => {
    if (filters.categories?.length) {
      const match = filters.categories.some((cat) => c.categories.includes(cat));
      if (!match) return false;
    }
    if (filters.difficulties?.length && !filters.difficulties.includes(c.difficulty)) {
      return false;
    }
    if (filters.yearFrom !== undefined && c.year < filters.yearFrom) return false;
    if (filters.yearTo !== undefined && c.year > filters.yearTo) return false;
    if (terms.length) {
      const hay = haystack(c);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  switch (filters.sort ?? "relevance") {
    case "year-desc":
      out = [...out].sort((a, b) => b.year - a.year);
      break;
    case "year-asc":
      out = [...out].sort((a, b) => a.year - b.year);
      break;
    case "title":
      out = [...out].sort((a, b) => a.shortTitle.localeCompare(b.shortTitle));
      break;
    default:
      break;
  }

  return out;
}

export function categoryCounts(): Record<CaseCategory, number> {
  const counts = {} as Record<CaseCategory, number>;
  for (const c of CASES) {
    for (const cat of c.categories) {
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
  }
  return counts;
}

export function difficultyCounts(): Record<Difficulty, number> {
  const counts = {} as Record<Difficulty, number>;
  for (const c of CASES) counts[c.difficulty] = (counts[c.difficulty] ?? 0) + 1;
  return counts;
}

export function allTags(): string[] {
  return Array.from(new Set(CASES.flatMap((c) => c.tags))).sort();
}
