export const FAQS = [
  { q: 'Which areas does NammaFix serve?', a: 'We are launching in Chennai and opening locality by locality. You can only book in localities and services that are currently enabled. If your locality is not listed yet, create an account and we will include it as we expand.' },
  { q: 'How do I know a technician is verified?', a: 'Before a technician can receive any job, NammaFix checks their identity document, verifies their phone number, contacts a reference and assesses their skills. An administrator must then approve them.' },
  { q: 'How does pricing work?', a: 'Some services have a fixed price shown before you book. Others are inspection-based: you pay an inspection charge, the technician gives a written estimate, and no chargeable work starts until you approve it.' },
  { q: 'How do I pay?', a: 'After the job is completed you pay the technician by cash or UPI. Online card/gateway payments are not available yet.' },
  { q: 'Can I cancel a booking?', a: 'You can cancel online until the technician starts work. After that, please contact support. See the Cancellation Policy for details.' },
  { q: 'What if something goes wrong?', a: 'Raise a complaint from your booking page or create a support ticket from your account. Our team reviews it and updates you in the app.' },
  { q: 'How do I become a technician?', a: 'Create an account, open “Become a technician”, submit your details, documents and references. Our team will review your application.' },
]

// Set to true only after a qualified lawyer has reviewed and approved the policy text below.
export const LEGAL_REVIEWED = false

export const POLICIES: Record<string, { title: string; sections: [string, string][] }> = {
  terms: { title: 'Terms & Conditions', sections: [
    ['About NammaFix', 'NammaFix is a marketplace that connects households with independent service professionals. Technicians are independent professionals, not employees of NammaFix.'],
    ['Accounts', 'You must provide accurate information and keep your login secure. You are responsible for activity under your account.'],
    ['Bookings and pricing', 'Fixed-price services are charged at the price shown at booking. For inspection-based services you pay the inspection charge and any estimate you approve in the app. Do not agree to chargeable work that is not in an approved estimate.'],
    ['Payments', 'Payment is made to the technician by cash or UPI after the job. Payments are recorded and verified by NammaFix. NammaFix does not currently process online card payments.'],
    ['Conduct', 'Customers must provide safe access and accurate job details. Abuse of technicians or the platform may lead to account suspension.'],
    ['Limitation of liability', 'To the extent permitted by law, NammaFix is not liable for indirect losses. Nothing here limits rights you have under Indian consumer law.'],
    ['Contact', 'Use in-app support for questions about these terms.'],
  ] },
  privacy: { title: 'Privacy Policy', sections: [
    ['What we collect', 'Name, phone number, email, addresses you save, booking details and photos you upload. Technicians also provide identity documents and references.'],
    ['How we use it', 'To create your account, fulfil bookings, assign technicians, handle payments and support, and keep the platform safe. Technicians see only the customer details needed for an assigned job.'],
    ['Identity documents', 'Technician documents are stored privately and are visible only to the technician and NammaFix administrators.'],
    ['Sharing', 'We share your name, phone number and address with the technician assigned to your booking. We do not sell personal data.'],
    ['Analytics and marketing', 'We use privacy-conscious analytics without personal identifiers. We send promotional messages only with your consent, which you can withdraw at any time.'],
    ['Your rights', 'You can ask to access, correct or delete your data through in-app support.'],
  ] },
  'cancellation-policy': { title: 'Cancellation Policy', sections: [
    ['Before assignment or acceptance', 'You can cancel online at no charge while your booking is waiting for a technician or has been assigned but work has not begun.'],
    ['After the technician has arrived or work has started', 'Online cancellation is no longer available. Please contact support. An inspection charge may apply if the technician has already visited.'],
    ['Cancellation by NammaFix or a technician', 'If we cannot provide a technician, your booking will be cancelled and you will not be charged.'],
  ] },
  'refund-policy': { title: 'Refund Policy', sections: [
    ['When refunds apply', 'If you were charged for a service that was not delivered, or charged an amount different from the approved price or estimate, raise a complaint from your booking page.'],
    ['How refunds are handled', 'Because payments are made by cash or UPI directly to the technician, NammaFix reviews each complaint and arranges a resolution, which may include recovering the amount from the technician and returning it to you.'],
    ['Timelines', 'Refund timelines will be confirmed by NammaFix support when your complaint is reviewed.'],
  ] },
}
