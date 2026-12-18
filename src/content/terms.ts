/**
 * Propella Terms of Use: the single source for the website and the app
 * (the app keeps an identical copy in lib/termsContent.ts).
 *
 * When the text changes, set a new TERMS_VERSION (the effective date). Signed-in
 * users who accepted an older version are asked to accept the new one, and each
 * acceptance is logged with its version, time and device
 * (public.terms_acceptances).
 */
export const TERMS_VERSION = '2026-12-17'
/** The day this version takes effect (YYYY-MM-DD). */
export const TERMS_EFFECTIVE = '2026-12-17'

export interface TermsSection {
  title: string
  paragraphs?: string[]
  bullets?: string[]
  /** Paragraphs shown after the bullets. */
  after?: string[]
}

export const CONTACT = {
  email: 'Propellacm@gmail.com',
  phone: '+237 672 239 591',
}

export const TERMS: Record<'en' | 'fr', TermsSection[]> = {
  en: [
    {
      title: '1. About these terms',
      paragraphs: [
        'These Terms of Use apply to the Propella app and website. By creating an account or using Propella you agree to them, together with our Privacy Policy.',
        'Each version has a date. When we change these terms we show you the new version and ask you to accept it before you continue. We keep a record of the version you accepted, when, and on which device.',
      ],
    },
    {
      title: '2. What Propella does',
      paragraphs: [
        'Propella helps people in Cameroon find homes, land and short stays. Owners, landlords, agents and hosts publish listings; visitors browse them, book site visits, book stays and close deals through the app.',
        'Propella is a platform. Unless we say otherwise, we are not the owner, landlord, seller or agent of a listed property, and we are not a party to the rental, sale or stay agreement between users.',
      ],
    },
    {
      title: '3. Your account',
      bullets: [
        'Give accurate information and keep it up to date.',
        'Keep your password and sign-in methods secure. You are responsible for what happens in your account.',
        'Tell us straight away if you think someone else is using your account.',
        'One person per account. Do not create accounts for someone else or pretend to be someone else.',
      ],
    },
    {
      title: '4. Listings',
      paragraphs: ['If you publish a listing, you confirm that you own the property or are allowed to list it, and that:'],
      bullets: [
        'the price, location, size, rooms and photos are true and current, and the price in the description matches the price you enter;',
        'the property is available, and you mark it unavailable as soon as it is not;',
        'what you state about the property, such as the land title (titre foncier) status, is true to your knowledge;',
        'the listing contains no phone numbers, WhatsApp links, email addresses or other contact details. Visitors reach you through Propella.',
      ],
      after: [
        'We may hide contact details, correct obvious errors, ask for documents, or remove a listing that breaks these terms or the law.',
      ],
    },
    {
      title: '5. Verification badges',
      paragraphs: ['Badges tell you what Propella has checked, and nothing more:'],
      bullets: [
        'An ID-verified agent or owner has shown us an identity document that we reviewed.',
        'A verified listing has had documents or details reviewed by us on the date shown.',
        'Information marked as stated by the owner or seller, such as the land title status, has not been checked by Propella.',
      ],
      after: [
        'A badge is not a guarantee. Before you pay rent, an advance or a purchase price, visit the property and check the documents yourself, for example with a notary for land.',
      ],
    },
    {
      title: '6. Site visits and the visit fee',
      bullets: [
        'To visit a property for rent or sale you book a site visit in the app: you choose a day and a part of the day, and pay the visit fee shown before payment with MTN Mobile Money or Orange Money.',
        'The agent confirms the time or suggests another one. You agree the exact hour in chat, which opens once the visit is booked.',
        'Propella holds the visit fee. The agent’s share is paid out only after you mark the visit as done in the app.',
        'If the visit does not take place because the property is no longer available, the agent does not come, or the listing is false, request a refund in the app. We review every request and, when it is approved, refund the fee to the Mobile Money number you paid with.',
        'Once you have marked a visit as done, the fee is not refundable, except where the listing turns out to be fraudulent.',
        'Before booking you can ask the agent a few set questions in the app. Free messaging opens after a visit is booked.',
      ],
    },
    {
      title: '7. Stays',
      bullets: [
        'You book a room for set dates and pay through the app. The total, and what is refundable, are shown before you pay.',
        'Propella holds the payment and releases the host’s share as described in the booking. Our commission is included in the price you see.',
        'Hosts must keep availability and prices accurate and honour confirmed bookings.',
      ],
    },
    {
      title: '8. Deals',
      bullets: [
        'For a rental or sale agreed through Propella, payments made in the app are held until the deal is confirmed.',
        'The platform fee and the amount the agent receives are shown before you pay.',
      ],
    },
    {
      title: '9. Payments and fees',
      bullets: [
        'All fees are shown before you pay. Payments are processed by our payment partners; your Mobile Money operator may charge its own fees.',
        'Pay only through Propella for anything booked through Propella. We cannot help with money paid outside the app.',
      ],
    },
    {
      title: '10. What is not allowed',
      bullets: [
        'Sharing or asking for phone numbers, WhatsApp, email or other contacts in listings, questions or chat to avoid the visit fee or other fees.',
        'Asking for or making payments outside Propella for something booked through it.',
        'Fake, misleading or duplicate listings, and listing property you are not allowed to list.',
        'Scams, fraud or requests for advance payments before a visit.',
        'Harassment, hate, threats, sexual content or discrimination, including refusing people because of their ethnicity, religion, gender or origin.',
        'Impersonating others, creating fake accounts or posting fake reviews.',
        'Spam, and any illegal activity.',
      ],
      after: [
        'We have zero tolerance for these. You can report a listing or a user and block a user at any time. We review reports, and may remove content and suspend or close accounts without notice.',
      ],
    },
    {
      title: '11. Messages and notifications',
      paragraphs: [
        'We send notifications about your visits, stays, deals, questions and messages. Messages may be reviewed when they are reported or when we investigate fraud.',
      ],
    },
    {
      title: '12. Content and intellectual property',
      paragraphs: [
        'You keep ownership of the photos, videos and text you post. You allow Propella to show, resize, watermark and share them to run and promote the service.',
        'The Propella app, website, name and logo belong to Propella.',
      ],
    },
    {
      title: '13. Disclaimers',
      paragraphs: [
        'Listings are published by users. We work to keep them accurate but do not guarantee the accuracy of listing information, that a property is available, or that a rental, sale or stay will succeed. The service may sometimes be unavailable.',
      ],
    },
    {
      title: '14. Liability',
      paragraphs: [
        'Propella is not liable for indirect or consequential losses from using the service. Our total liability to you is limited to the fees you paid to Propella in the 12 months before the claim. Nothing in these terms limits rights you have under the law of Cameroon that cannot be limited.',
      ],
    },
    {
      title: '15. Suspension and closing your account',
      paragraphs: [
        'We may suspend or close an account that breaks these terms. You can close your account at any time from your profile or by contacting us. Bookings and payments in progress are settled first.',
      ],
    },
    {
      title: '16. Governing law',
      paragraphs: ['These terms are governed by the laws of Cameroon. Disputes go to the courts of Cameroon.'],
    },
    {
      title: '17. Contact',
      paragraphs: ['Questions about these terms:'],
    },
  ],
  fr: [
    {
      title: '1. À propos de ces conditions',
      paragraphs: [
        'Les présentes Conditions d’utilisation s’appliquent à l’application et au site Propella. En créant un compte ou en utilisant Propella, vous les acceptez, ainsi que notre Politique de confidentialité.',
        'Chaque version est datée. Lorsque nous modifions ces conditions, nous vous présentons la nouvelle version et vous demandons de l’accepter avant de continuer. Nous conservons la version que vous avez acceptée, la date et l’appareil utilisé.',
      ],
    },
    {
      title: '2. Ce que fait Propella',
      paragraphs: [
        'Propella aide à trouver des logements, des terrains et des séjours au Cameroun. Les propriétaires, bailleurs, agents et hôtes publient des annonces ; les visiteurs les consultent, réservent des visites, des séjours et concluent des affaires via l’application.',
        'Propella est une plateforme. Sauf indication contraire, nous ne sommes ni propriétaire, ni bailleur, ni vendeur, ni agent du bien annoncé, et nous ne sommes pas partie au contrat de location, de vente ou de séjour conclu entre utilisateurs.',
      ],
    },
    {
      title: '3. Votre compte',
      bullets: [
        'Fournissez des informations exactes et tenez-les à jour.',
        'Protégez votre mot de passe et vos moyens de connexion. Vous êtes responsable de ce qui se passe sur votre compte.',
        'Prévenez-nous immédiatement si vous pensez que quelqu’un d’autre utilise votre compte.',
        'Un compte par personne. Ne créez pas de compte pour quelqu’un d’autre et ne vous faites pas passer pour une autre personne.',
      ],
    },
    {
      title: '4. Annonces',
      paragraphs: ['Si vous publiez une annonce, vous confirmez être propriétaire du bien ou autorisé à l’annoncer, et que :'],
      bullets: [
        'le prix, l’emplacement, la surface, les pièces et les photos sont exacts et à jour, et le prix indiqué dans la description correspond au prix saisi ;',
        'le bien est disponible, et vous le marquez indisponible dès qu’il ne l’est plus ;',
        'ce que vous déclarez sur le bien, par exemple la situation du titre foncier, est exact à votre connaissance ;',
        'l’annonce ne contient ni numéro de téléphone, ni lien WhatsApp, ni adresse e-mail, ni autre coordonnée. Les visiteurs vous contactent via Propella.',
      ],
      after: [
        'Nous pouvons masquer des coordonnées, corriger des erreurs évidentes, demander des documents ou retirer une annonce contraire à ces conditions ou à la loi.',
      ],
    },
    {
      title: '5. Badges de vérification',
      paragraphs: ['Les badges indiquent ce que Propella a vérifié, rien de plus :'],
      bullets: [
        'Un agent ou propriétaire à identité vérifiée nous a présenté une pièce d’identité que nous avons examinée.',
        'Une annonce vérifiée a fait l’objet d’un examen de documents ou d’informations à la date indiquée.',
        'Les informations indiquées comme déclarées par le propriétaire ou le vendeur, comme le titre foncier, n’ont pas été vérifiées par Propella.',
      ],
      after: [
        'Un badge n’est pas une garantie. Avant de payer un loyer, une avance ou un prix d’achat, visitez le bien et vérifiez vous-même les documents, par exemple auprès d’un notaire pour un terrain.',
      ],
    },
    {
      title: '6. Visites et frais de visite',
      bullets: [
        'Pour visiter un bien à louer ou à vendre, vous réservez une visite dans l’application : vous choisissez un jour et un moment de la journée, puis payez les frais de visite affichés avant le paiement, par MTN Mobile Money ou Orange Money.',
        'L’agent confirme l’horaire ou en propose un autre. Vous convenez de l’heure exacte dans la messagerie, ouverte dès que la visite est réservée.',
        'Propella conserve les frais de visite. La part de l’agent ne lui est versée qu’après que vous avez indiqué dans l’application que la visite a eu lieu.',
        'Si la visite n’a pas lieu parce que le bien n’est plus disponible, que l’agent ne vient pas ou que l’annonce est fausse, demandez un remboursement dans l’application. Nous examinons chaque demande et, si elle est acceptée, remboursons les frais sur le numéro Mobile Money utilisé pour payer.',
        'Une fois la visite indiquée comme effectuée, les frais ne sont plus remboursables, sauf si l’annonce se révèle frauduleuse.',
        'Avant de réserver, vous pouvez poser à l’agent quelques questions prédéfinies dans l’application. La messagerie libre s’ouvre une fois la visite réservée.',
      ],
    },
    {
      title: '7. Séjours',
      bullets: [
        'Vous réservez une chambre pour des dates précises et payez dans l’application. Le total et ce qui est remboursable sont affichés avant le paiement.',
        'Propella conserve le paiement et verse la part de l’hôte comme indiqué dans la réservation. Notre commission est incluse dans le prix affiché.',
        'Les hôtes doivent tenir à jour disponibilités et prix, et honorer les réservations confirmées.',
      ],
    },
    {
      title: '8. Affaires (deals)',
      bullets: [
        'Pour une location ou une vente conclue via Propella, les paiements effectués dans l’application sont conservés jusqu’à la confirmation de l’affaire.',
        'Les frais de plateforme et le montant reçu par l’agent sont affichés avant le paiement.',
      ],
    },
    {
      title: '9. Paiements et frais',
      bullets: [
        'Tous les frais sont affichés avant le paiement. Les paiements sont traités par nos partenaires de paiement ; votre opérateur Mobile Money peut appliquer ses propres frais.',
        'Payez uniquement via Propella pour tout ce qui est réservé via Propella. Nous ne pouvons pas intervenir pour un paiement effectué hors de l’application.',
      ],
    },
    {
      title: '10. Ce qui est interdit',
      bullets: [
        'Partager ou demander des numéros de téléphone, WhatsApp, e-mail ou autres coordonnées dans les annonces, les questions ou la messagerie pour éviter les frais de visite ou d’autres frais.',
        'Demander ou effectuer un paiement hors de Propella pour quelque chose réservé via Propella.',
        'Les annonces fausses, trompeuses ou en double, et l’annonce d’un bien que vous n’êtes pas autorisé à proposer.',
        'Les arnaques, la fraude ou les demandes de paiement d’avance avant une visite.',
        'Le harcèlement, la haine, les menaces, les contenus sexuels ou la discrimination, y compris refuser quelqu’un en raison de son ethnie, sa religion, son genre ou son origine.',
        'Se faire passer pour quelqu’un d’autre, créer de faux comptes ou publier de faux avis.',
        'Le spam et toute activité illégale.',
      ],
      after: [
        'Nous appliquons une tolérance zéro. Vous pouvez à tout moment signaler une annonce ou un utilisateur et bloquer un utilisateur. Nous examinons les signalements et pouvons retirer des contenus, suspendre ou fermer des comptes sans préavis.',
      ],
    },
    {
      title: '11. Messages et notifications',
      paragraphs: [
        'Nous envoyons des notifications sur vos visites, séjours, affaires, questions et messages. Les messages peuvent être examinés lorsqu’ils sont signalés ou en cas d’enquête pour fraude.',
      ],
    },
    {
      title: '12. Contenus et propriété intellectuelle',
      paragraphs: [
        'Vous restez propriétaire des photos, vidéos et textes que vous publiez. Vous autorisez Propella à les afficher, redimensionner, marquer d’un filigrane et partager pour faire fonctionner et promouvoir le service.',
        'L’application, le site, le nom et le logo Propella appartiennent à Propella.',
      ],
    },
    {
      title: '13. Limites de garantie',
      paragraphs: [
        'Les annonces sont publiées par les utilisateurs. Nous veillons à leur exactitude mais ne garantissons ni l’exactitude des informations, ni la disponibilité d’un bien, ni la réussite d’une location, d’une vente ou d’un séjour. Le service peut parfois être indisponible.',
      ],
    },
    {
      title: '14. Responsabilité',
      paragraphs: [
        'Propella n’est pas responsable des pertes indirectes liées à l’utilisation du service. Notre responsabilité totale envers vous est limitée aux frais que vous avez payés à Propella au cours des 12 mois précédant la réclamation. Rien dans ces conditions ne limite les droits que vous accorde la loi camerounaise et qui ne peuvent être limités.',
      ],
    },
    {
      title: '15. Suspension et fermeture du compte',
      paragraphs: [
        'Nous pouvons suspendre ou fermer un compte qui enfreint ces conditions. Vous pouvez fermer votre compte à tout moment depuis votre profil ou en nous contactant. Les réservations et paiements en cours sont d’abord réglés.',
      ],
    },
    {
      title: '16. Droit applicable',
      paragraphs: ['Ces conditions sont régies par le droit camerounais. Les litiges relèvent des tribunaux du Cameroun.'],
    },
    {
      title: '17. Contact',
      paragraphs: ['Questions sur ces conditions :'],
    },
  ],
}

/** "17 December 2026" / "17 décembre 2026". */
export function termsEffectiveLabel(language: string) {
  const [y, m, d] = TERMS_EFFECTIVE.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(language.startsWith('fr') ? 'fr-FR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function termsFor(language: string): TermsSection[] {
  return language.startsWith('fr') ? TERMS.fr : TERMS.en
}
