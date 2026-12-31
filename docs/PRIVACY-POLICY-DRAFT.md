# LOOP Privacy Policy

> **DRAFT — NOT APPROVED FOR PUBLICATION**
>
> This working draft is tailored to the current LOOP FUTIA prototype and the product direction approved by the project owner. It deliberately identifies planned features separately from features visible in the current code. It is not a substitute for review by a qualified privacy lawyer. Do not publish it or collect production users' data under it until every bracketed field is completed, the actual backend and vendors are verified, retention periods are approved, and the described controls are implemented and tested.

**Effective date:** [Insert date]  
**Last updated:** [Insert date]  
**Service:** LOOP (the “Platform” or “Service”)  
**Data controller / operator:** Richard Sunday (individual operator)  
**Contact address:** 8 Ntuen ibok lane, Ikot Abasi, Nigeria  
**Privacy contact:** sundayrichard686@gmail.com  
**Data Protection Officer / representative (if required):** [To be confirmed after assessing whether appointment is legally required]

## 1. About this policy

This Privacy Policy explains how the operator identified above collects, uses, stores, shares and protects personal data when people use LOOP, contact us, or interact with our services.

LOOP is being developed as a global social platform. FUTIA (Federal University of Technology, Ikot Abasi) is an important early community, but access to LOOP generally is not intended to be limited to FUTIA students. FUTIA-specific verification and community permissions are separate from ordinary account access and from LOOP Premium subscriptions.

This policy applies to the LOOP mobile application, related websites and services that link to it. A separate notice may apply where a feature clearly explains that it has its own data practices.

We aim to collect only data that is reasonably needed, explain why it is used, protect it, and provide ways to exercise privacy rights.

## 2. Important distinction: prototype and planned features

The version of the project reviewed for this draft is a development prototype. It contains Supabase authentication and profile integration, but its feed examples and much of its social interaction experience are still local preview functionality. The reviewed code also includes device photo-library selection, voice recording permission requests and user-initiated sharing.

The following capabilities are product plans, not claims that they are already operating in production: fully server-backed posts and media, messaging, notifications, communities, student verification review, video uploads, AI-powered recommendations and algorithm oversight, Premium payments, data export, and in-app account deletion.

When a planned feature is introduced, we must update this notice where necessary, configure the relevant privacy and security controls, and provide any required notice or consent before processing personal data through it. A feature must not be activated merely because it appears in a roadmap or interface.

## 3. Personal data we may process

The exact categories depend on which features are enabled and which information a person chooses to provide.

### 3.1 Account and sign-in information

When account registration and sign-in are enabled, the authentication provider may process account identifiers and credentials-related information, such as an email address, authentication identifiers, sign-in events and session information. LOOP should not store readable passwords.

The current project uses Supabase Auth and persists authentication sessions through the app's configured local storage. The exact registration fields and authentication options must be confirmed before launch.

### 3.2 Profile information

The current profile integration reads or writes these profile fields:

- Account identifier;
- Username;
- Display name;
- Department, where supplied; and
- Profile image/avatar URL, where supplied.

Additional profile fields will be described here before they are collected.

### 3.3 Content and interactions

When the corresponding server-backed features are launched, LOOP may process content and activity that users choose to create or share, including:

- Text posts, images, videos, voice notes and polls;
- Comments, replies, reactions, reposts and other interactions;
- Profile details, follows and community membership;
- Status updates, which are intended to expire after 24 hours;
- Messages and attachments sent through private or group conversations; and
- Reports, blocks and appeals submitted to protect the community.

Some of these interactions are currently represented by local prototype data and are not yet a live server-backed service. The production implementation must document which content is public, visible to followers, limited to a community, or private. Private messages must not be treated as public posts.

### 3.4 FUTIA student verification information

If a person chooses to request FUTIA student verification, the planned review process may request:

- Full name;
- Department;
- Phone number; and
- A document or image reasonably demonstrating admission or current student status, such as a student identity card, admission letter or fee-clearance evidence.

Verification material is intended to be used only to assess the verification request, prevent impersonation and administer FUTIA-specific permissions. It must be restricted to specifically authorised reviewers, kept separate from public profile content, protected against unnecessary access, and deleted according to a documented verification-retention schedule.

Student verification is not a condition for ordinary global LOOP access. Paying for LOOP Premium must never grant FUTIA verification or student-only permissions. The verification workflow is not yet implemented in the reviewed prototype.

### 3.5 Device, app and diagnostic information

The app and its infrastructure providers may process limited technical information needed to operate and secure the service, such as app version, device/operating-system information, network identifiers including IP address, timestamps, crash reports, diagnostic events, and security logs. The actual fields depend on the production configuration and providers. We will not claim to collect precise location unless a feature requests it and the user is clearly informed.

### 3.6 Photos, microphone and media

The current app code can request access to the device photo library when a user chooses to attach an image, and can request microphone permission when a user chooses to record a voice note. The operating system presents the relevant permission prompt.

The app should access these capabilities only when the user invokes the related feature. Denying permission should not prevent use of unrelated features. The current prototype selects local media and records a local voice note; production upload, storage, processing and deletion practices must be explained before those features are enabled.

### 3.7 Payments and Premium

LOOP Premium is planned as a globally available paid subscription, separate from FUTIA student verification. The reviewed project does not establish a live payment processor or production billing flow. If subscriptions are introduced, the payment provider will generally handle payment-card details. LOOP should receive only the transaction, subscription and entitlement information needed to provide the purchase, manage renewals, prevent fraud and handle support. The provider's identity, data handled, recurring-payment terms and cancellation process must be disclosed before payments launch.

### 3.8 Support, reports and communications

If users contact support, report content or accounts, appeal moderation decisions, or send privacy requests, we may process the information and correspondence they provide, along with records needed to investigate and respond.

## 4. How and why we use personal data

Depending on the feature and applicable law, we may use personal data to:

- Create and secure accounts, authenticate users and maintain sessions;
- Create and display profiles and user-selected content;
- Operate feeds, search, messaging, communities, notifications and other social features when enabled;
- Review FUTIA student-verification requests and apply the correct access permissions;
- Provide Premium subscriptions and customer support when billing is launched;
- Detect spam, fraud, impersonation, harassment, security threats and violations of platform rules;
- Investigate reports, enforce our Terms of Service and protect users;
- Diagnose errors, maintain reliability and improve performance;
- Respect privacy choices, process access/deletion requests and comply with legal obligations; and
- Provide optional communications or marketing only where permitted and, when required, with separate consent.

We will identify an appropriate lawful basis for each processing purpose. Depending on the circumstances, this may include performing a contract with the user, complying with a legal obligation, pursuing a legitimate interest that does not override the person's rights, protecting vital interests, or obtaining consent. Consent will not be used as a blanket substitute for identifying the correct lawful basis.

## 5. Recommendations, AI and automated systems

AI-powered recommendation and algorithm-oversight capabilities are planned for LOOP; they are not represented as active in the prototype reviewed for this draft.

When introduced, recommendation systems may use signals such as followed accounts, selected interests, content interactions, viewing or engagement activity, language or community choices, and explicit feedback (for example, “Not interested”) to rank content that may be relevant to a user.

LOOP's intended approach is to provide meaningful user controls, including a chronological or following-based feed, the ability to reset or adjust recommendations, and explanations of why content is recommended. The planned AI oversight layer will evaluate recommendation quality, diversity, fairness, safety and manipulation risks. It will operate under documented rules and human oversight; it will not have unrestricted authority to impose serious account penalties.

Before any AI provider or external model receives personal data, LOOP must identify that provider, the data sent, the purpose, storage/retention terms, international-transfer arrangements and whether provider training is disabled or otherwise controlled. We will not promise that a provider never retains or trains on data until its contract and configuration have been verified.

We do not intend to make decisions with legal or similarly significant effects solely through automated processing without the safeguards and rights required by applicable law. Users will be told about relevant profiling, its purposes and likely effects, and how to object or request human review where applicable.

## 6. Public, community and private content

Content shared to a public profile, public feed or public community may be visible to other users and may be copied, captured or reshared by them. Users should avoid publishing information they do not want to make public.

Content shared to a restricted community or private conversation is intended to be available only to its authorised participants, subject to necessary service-provider processing, security review, reports, legal obligations and the limits explained in the relevant feature.

Before launch, each sharing audience must be clearly labelled at the point of posting. LOOP must implement and test access controls so that private content is not exposed through public feeds, search, APIs or unauthorised accounts.

## 7. When we share personal data

We do not sell personal data. We may share limited personal data only where necessary and appropriately protected, including with:

- **Infrastructure and service providers:** providers supporting authentication, database hosting, file storage, delivery, security, diagnostics, customer support and other essential operations. Supabase is used in the current project for authentication and database integration. The production provider list, service locations and roles must be published before launch.
- **AI and moderation providers:** only if and when those services are enabled, and only under documented instructions and appropriate contractual and technical safeguards.
- **Payment providers:** if Premium subscriptions are launched, to process payments, subscriptions, refunds and fraud prevention.
- **Other users:** information and content a user chooses to make public or share with a selected audience.
- **Authorities and other parties:** where disclosure is required by law, valid legal process, or is reasonably necessary to protect users, rights, safety or the integrity of the service.
- **Business successors:** if LOOP is involved in a merger, restructuring, financing or sale, subject to appropriate confidentiality and legal protections.

We require service providers processing data for LOOP to be bound by appropriate data-protection and confidentiality obligations. We will not permit providers to use LOOP personal data for their own unrelated purposes.

## 8. International data transfers

LOOP is intended for global use and may rely on service providers or infrastructure located in countries other than the user's country. This may result in personal data being transferred internationally.

Before production launch, we must identify the countries and providers involved, determine the applicable transfer requirements, and put legally required safeguards in place. Users may contact us for information about relevant safeguards, subject to applicable law.

## 9. Data retention

We keep personal data only for as long as reasonably necessary for the purpose for which it was collected, unless a longer period is required or permitted by law. Retention depends on the type of data, the feature, security needs and legal obligations.

Before launch, LOOP must approve and publish a retention schedule covering at least:

- Account and profile data;
- Posts, comments, messages and media;
- FUTIA verification documents and review records;
- Reports, moderation decisions and appeals;
- Security, diagnostic and audit logs;
- Consent and policy-version records;
- Payment and transaction records, if applicable; and
- Backups and disaster-recovery copies.

When data is no longer needed, it will be securely deleted or irreversibly anonymised. Backup copies may take a defined, limited period to expire from routine backup cycles; the production schedule must be stated here once confirmed. Data may be retained where required for legal claims, fraud prevention, safety investigations or legal compliance, but only for the applicable purpose and period.

## 10. Account access, download and deletion

Users will be able to request access to and correction of their personal data, and LOOP intends to provide an in-app data-download and account-deletion process.

The planned account-deletion path is **Settings → Account → Delete Account**. It must clearly explain what will be deleted, what may remain temporarily or be retained by law, and what happens to content already shared with other users. The user must be able to verify the request securely and receive confirmation of its status.

Deleting an account must not be a mere sign-out or profile-hiding action. The production deletion workflow must revoke sessions, remove or anonymise account-linked personal data from active systems, address user media and relevant derived data, and propagate deletion to processors where required. Information that must be retained for legal, security or dispute purposes will be restricted and retained only for the applicable period.

The in-app deletion and data-export functions are not yet confirmed as implemented in the reviewed prototype. Until they are available, privacy requests may be sent to [insert privacy email address]. We will verify the requester’s identity proportionately and respond within the period required by applicable law.

## 11. Your privacy rights

Depending on your location and applicable law, you may have rights to:

- Be informed about the processing of your personal data;
- Request confirmation and access to your personal data;
- Obtain a copy of personal data in an appropriate format;
- Correct inaccurate or incomplete information;
- Request erasure or deletion in applicable circumstances;
- Request restriction of processing;
- Object to certain processing, including direct marketing and certain legitimate-interest processing;
- Withdraw consent where processing is based on consent;
- Request data portability where the legal conditions apply;
- Challenge certain automated decisions or request human review; and
- Lodge a complaint with the relevant data-protection authority.

For users protected by Nigerian law, this includes rights under the Nigeria Data Protection Act 2023 and the applicable instruments issued by the Nigeria Data Protection Commission. Users in other jurisdictions may have additional rights under local laws, including the GDPR where it applies.

To exercise a right, contact [insert privacy email address]. We may ask for information needed to verify identity and locate the relevant records. We will not unlawfully discriminate against users for exercising privacy rights.

## 12. Security

We use, and will continue to develop, appropriate technical and organisational safeguards designed to protect personal data against unauthorised access, loss, alteration, disclosure or destruction. Safeguards should include access controls, least-privilege administration, secure authentication, encryption in transit, appropriate encryption at rest, backups, monitoring, vulnerability management and incident-response procedures.

No online service can guarantee absolute security. If a personal-data breach occurs, we will investigate, take steps to reduce harm, and notify affected individuals and regulators where required by law.

## 13. Children's privacy and age requirements

LOOP must establish and enforce a clear minimum-age policy before public launch. The minimum age and any parental/guardian-consent process must be assessed against the laws of the countries where LOOP is offered, including Nigerian requirements where applicable.

We do not intend to knowingly collect children's personal data in violation of applicable law. If we learn that personal data has been collected unlawfully from a child, we will take appropriate steps to address it, which may include deleting the data or account.

LOOP's minimum registration age is **16**. We do not intend to knowingly allow anyone under 16 to create an account. A person aged 16 or 17 is still a child for relevant purposes under the Nigeria Data Protection Act 2023. Section 31 requires a data controller relying on consent for a child's personal data to obtain consent from a parent or legal guardian, and to use appropriate mechanisms to verify age and consent. Section 31(5) also contemplates rules for children aged 13 and above who specifically request electronic information-society services. The application of that provision and any applicable NDPC rules must be confirmed by Nigerian privacy counsel before LOOP onboards 16- or 17-year-olds. Until that review is complete, LOOP should apply the conservative approach of obtaining verifiable parent or legal-guardian consent wherever consent is the lawful basis for processing a 16- or 17-year-old's personal data. Age assurance must be proportionate and privacy-preserving; LOOP should not collect full identity documents from every user merely to check age unless a lawful, necessary and proportionate process has been established.

## 14. Third-party services and links

LOOP may contain links to third-party websites or services. Their privacy practices are governed by their own notices, not this policy. We encourage users to review those notices before providing information to third parties.

## 15. Changes to this policy

We may update this policy when the service, technology, providers or legal requirements change. We will update the “Last updated” date and provide notice of material changes through the app or another appropriate channel. Where a change requires consent, we will request it separately; continued use or silence will not be treated as consent where the law requires affirmative consent.

We will keep prior policy versions and the records needed to demonstrate which version was presented to a user and which consent choices were made.

## 16. Contact and complaints

For privacy questions, requests or complaints, contact:

**LOOP Privacy Contact**  
Controller: [Full legal name]  
Email: [Monitored privacy email address]  
Address: [Business/service address]  
Data Protection Officer or representative: [Details, if applicable]

If you are in Nigeria, you may also lodge a complaint with the **Nigeria Data Protection Commission (NDPC)**: https://ndpc.gov.ng/. You may also contact the supervisory authority in your country where local law gives you that right.

---

## Publication checklist — complete before this policy is approved

This checklist is an internal drafting aid and should not be displayed as part of the public-facing policy.

- [ ] Confirm the legal identity of the data controller/operator and its address.
- [ ] Create and monitor a dedicated privacy contact email.
- [ ] Confirm whether LOOP must appoint a Data Protection Officer or other representative.
- [ ] Audit every production data flow, Supabase table, Storage bucket, Edge Function, analytics SDK and external API.
- [ ] Confirm Supabase project region, subprocessors, retention, backup and deletion behaviour.
- [x] Set the proposed minimum registration age at 16.
- [ ] Obtain Nigerian privacy-law review of onboarding users aged 16–17 under NDPA section 31(1) and 31(5), including any applicable NDPC rules; implement age assurance and verifiable parent/guardian consent where required before onboarding those users.
- [ ] Approve a data-retention schedule, including verification evidence, messages, reports, logs and backups.
- [ ] Implement and test account deletion, data access/export, correction and consent withdrawal workflows.
- [ ] Define exactly what is public, community-only, follower-only and private; test backend access policies.
- [ ] Before launching AI features, document the model/provider, inputs, purposes, retention, training settings, profiling logic, user controls, human review and impact assessment.
- [ ] Before launching Premium, identify the payment provider and publish its role and relevant data handling.
- [ ] Complete a privacy/data-protection impact assessment where required, especially for student-document verification, profiling, large-scale monitoring or other high-risk processing.
- [ ] Review cross-border transfers and put required safeguards in place.
- [ ] Prepare a separate Terms of Service and separate, granular consent screens. A privacy policy explains processing; it is not itself consent.
- [ ] Have Nigerian privacy counsel review compliance with the Nigeria Data Protection Act 2023 and NDPC GAID 2025, and assess additional laws in launch markets.
- [ ] Make the policy accessible in-app and on a public web URL before registration or data collection.

## Legal and regulatory reference points for review

- Nigeria Data Protection Act 2023: https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf
- Nigeria Data Protection Commission, General Application and Implementation Directive 2025: https://ndpc.gov.ng/wp-content/uploads/2025/03/NDP-ACT-GAID-2025-MARCH-20TH.pdf
- EU General Data Protection Regulation (where applicable): https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng