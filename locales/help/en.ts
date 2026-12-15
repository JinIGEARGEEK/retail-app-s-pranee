export default {
  pageTitle: 'Staff guide',
  heading: 'Staff guide',
  description: 'Three jobs cover most of the day. Each one takes a few taps.',
  open: 'Open {page}',
  tipsTitle: 'Good to know',
  jobs: {
    slips: {
      title: 'Check a payment slip',
      page: 'Payments',
      steps: [
        'Open Payments. The slips waiting for you are at the top.',
        'Open a slip. The system has already checked it: amount, receiver and duplicates.',
        'A green result matches the order. Press Confirm payment.',
        'A red or yellow result says what is wrong. Press Reject payment, the reason is filled in for you.',
        'The next waiting slip opens by itself until none are left.',
      ],
    },
    orders: {
      title: 'Move an order along',
      page: 'Orders',
      steps: [
        'Open Orders. Tap a tile such as To prepare to see only those orders.',
        'Open an order. One button at the top shows the next step.',
        'Press it once per step: preparing, then ready for pickup or out for delivery, then completed.',
        'The customer gets an update on LINE each time.',
      ],
    },
    delivery: {
      title: 'Send a delivery',
      page: 'Orders',
      steps: [
        'On a delivery order, press Out for delivery.',
        'Pick your own truck or a courier. For a courier, type the tracking number.',
        'The customer sees the delivery on their order page.',
        'When the goods arrive, press Completed.',
      ],
    },
  },
  tips: [
    'The red number on a menu is the work waiting for you in that menu.',
    'A customer called in? Create the order for them from Orders, no need to ask them to use the app.',
    'Wrong amount? Reject the slip with the missing amount, the customer only tops up the difference.',
    'Staff at a branch see only that branch. Admin sees every branch.',
  ],
}
