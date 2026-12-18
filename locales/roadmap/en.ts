export default {
  pageTitle: 'Roadmap',
  heading: 'Where the system goes next',
  description: 'What works today, what it takes to go live, and where the business can grow.',
  columns: {
    now: {
      title: 'Working in this demo',
      items: [
        'Customers order online and attach a transfer slip',
        'Slips checked by staff against the amount due',
        'General and contractor price lists, per customer',
        'Branches, stock, delivery zones, per km fees and promotions',
        'Dashboard for sales, customers and what needs doing',
        'Sign in with LINE and order updates in LINE (preview)',
      ],
    },
    live: {
      title: 'To go live',
      items: [
        'Real server and database, following the written API contract',
        'Send LINE messages for real (LINE Official Account)',
        'Hosting, daily backups and monitoring',
        'Train staff with the in-app guide, then pilot at one branch',
      ],
    },
    grow: {
      title: 'To grow',
      items: [
        'Order inside LINE (LIFF mini app or menu in the Official Account)',
        'Automatic slip check through a slip-verification service (quoted separately)',
        'Stock sync with the POS or accounting system',
        'Contractor credit terms, minimum order and bulk prices',
        'Accounting export and tax invoice automation',
        'More branches without new software',
      ],
    },
  },
  scale: {
    title: 'Built to grow',
    body: 'The screens are separate from the server. The API contract is already written, so the server can be built, replaced or scaled without redoing what staff and customers see.',
  },
}
