export default {
  pageTitle: 'Demo contents',
  heading: 'Demo contents',
  description: 'Follow the steps one by one, and tap a button to open that page (all data is fictional)',
  playingAs: 'You are trying it as',
  roles: { Customer: 'Customer', Staff: 'Branch staff', Admin: 'Admin' },
  go: 'Try this page',
  here: 'Showing in the phone',
  changeRole: 'Change role',
  frameTitle: 'The customer phone screen',
  bar: { label: 'Demo helper' },
  button: 'Contents',
  buttonLabel: 'Back to the demo contents',
  otherSide: {
    title: 'Try the other side too',
    Customer: 'You placed an order. Switch to the team to check the slip and confirm it.',
    Staff: 'Switch to a customer to see how they see the status you changed.',
    Admin: 'Switch to a customer to see how they browse and order.',
  },
  items: {
    Customer: {
      order: {
        title: "Place an order",
        hint: "Several ways, try them one by one",
        flows: {
          pickup: { title: "Order and pick up at the branch", steps: ["Pick a branch and tap Add on an item", "Open the cart and choose pickup", "Transfer the amount (scan the QR) and attach the slip"] },
          delivery: { title: "Have it delivered", steps: ["Put items in the cart and choose Delivery", "Pick the delivery area; see the fee and the branch delivery period", "Pick the day you want it (optional); days when every vehicle is booked cannot be picked", "Read the \"Spend … more for free delivery\" line and try to reach the promotion"] },
          promo: { title: "Try a delivery promotion (some items do not count)", steps: ["Pick สาขาบ้านพลับ, put cement or rebar in the cart until it passes ฿10,000, then choose Delivery", "The fee does not drop, because cement and rebar do not count toward the promotion", "Add other items, such as paint or cable, until what counts reaches ฿10,000; the fee drops with the first 30 km free"] },
          later: { title: "Order now, pay later", steps: ["Order without attaching a slip", "The order shows Awaiting payment and the shop holds the items", "Open the order and send the slip when ready"] },
          contractor: { title: "Contractor price (signs in as a contractor)", steps: ["The demo signs in as a contractor customer", "The same items cost less than for a general customer", "The order is labelled as charged at the contractor price"] },
        },
      },
      track: {
        title: "Track your orders",
        hint: "See which step an order is on",
        flows: {
          pay: { title: "An order to pay", steps: ["Open Orders, the Needs you section", "Tap the blue button on the order to pay and send the slip"] },
          rejected: { title: "Slip rejected, send again", steps: ["Open an order marked Slip rejected", "Read the reason and the missing amount", "Transfer the rest and send a new slip"] },
          receipt: { title: "Status, trip and receipt", steps: ["Open an order the shop has confirmed; see each step", "A delivery order the shop has put on a vehicle shows its Delivery trip: vehicle type and day", "Tap Receipt to view and print", "See the tracking number once it ships"] },
          again: { title: "Order again", steps: ["Open a finished order", "Tap Order again to refill the cart at today's prices"] },
        },
      },
      account: {
        title: "Profile and LINE",
        hint: "My settings",
        flows: {
          branch: { title: "Set your regular branch", steps: ["Open Profile and tap Regular branch", "Pick a branch; it follows you to any phone", "Go home to see it on top"] },
          line: { title: "Link LINE", steps: ["Tap Link LINE on your profile", "Tap Allow on the simulated LINE page", "The shop then updates you on LINE"] },
        },
      },
    },
    Staff: {
      slips: {
        title: "Check transfer slips",
        hint: "The system checks first (to see other results, have a customer attach an image named fake, wrong or short)",
        flows: {
          confirm: { title: "Confirm a payment", steps: ["Open Payments; slips to check are on top", "Tap a row to see the slip beside the amount due", "Tap Confirm payment"] },
          reject: { title: "Reject a short slip", steps: ["Tap Reject on a waiting slip", "Edit the reason and the missing amount", "The customer sees what still needs paying"] },
        },
      },
      orders: {
        title: "Manage orders",
        hint: "The customer is told every time",
        flows: {
          pickup: { title: "A pickup order", steps: ["Open a confirmed order", "Move it step by step: preparing, ready, completed"] },
          ship: { title: "A delivery, and the LINE preview", steps: ["Tap Out for delivery and choose store vehicle or carrier", "Enter the tracking number for a carrier", "Tap LINE preview to see the customer's message"] },
          cancel: { title: "Cancel with a reason", steps: ["Open an open order and tap Cancel order", "Give a reason; the stock goes back"] },
          edit: { title: "Change the items", steps: ["Open an order not yet paid and tap Edit", "Change quantity or price; totals and stock are recalculated"] },
        },
      },
      create: {
        title: "Create an order for a customer",
        hint: "Walk-in or phone orders",
        flows: {
          paid: { title: "Paid at the shop", steps: ["Tap Create order and search for the customer", "Pick items, quantity and how it is received", "Choose Paid at the shop and save; it starts as Confirmed"] },
          manual: { title: "An item not in the list", steps: ["On the create page tap Add manual line", "Enter name, unit and price", "It does not use stock and is not in item reports"] },
        },
      },
      trips: {
        title: "Delivery trips",
        hint: "Put the orders to deliver on each trip",
        flows: {
          plan: { title: "Create a trip and add orders", steps: ["Tap Create trip; pick the day, vehicle type and the estimated time", "Tap Add to trip on an order waiting for a trip (part of an order is fine)", "Watch the weight and size bars against the vehicle; a red warning shows when over, but the trip can still leave"] },
          time: { title: "How long a trip takes", steps: ["Once orders are on the trip, the system suggests the time from the distance to the farthest stop", "Tap Use suggestion to take it", "When a vehicle type has no hours left that day, no more trips can be made"] },
          send: { title: "Send out and finish", steps: ["Move the orders to Preparing first", "Tap Send out; customers are told it is on its way", "When delivered, tap All delivered; the orders are completed"] },
        },
      },
      items: {
        title: "Items and stock",
        hint: "Stock is per branch",
        flows: {
          receive: { title: "Receive stock", steps: ["Open Items and an item", "Tap Receive and enter the quantity", "See the stock history below"] },
          count: { title: "Count and correct", steps: ["Open an item and tap Edit quantity", "Enter what you counted; the difference is recorded"] },
        },
      },
      dashboard: {
        title: "See sales",
        hint: "Your branch at a glance",
        flows: {
          period: { title: "Pick a period", steps: ["Open the dashboard; see Needs doing now", "Pick 7 or 30 days, or your own dates"] },
          customers: { title: "The customer side", steps: ["Switch to the Customers tab", "See new, returning and regular customers"] },
        },
      },
      customers: {
        title: "Customers",
        hint: "History and team notes",
        flows: {
          note: { title: "Add a note", steps: ["Open Customers and a customer", "Add a note; the team sees it, the customer does not"] },
          tag: { title: "Tag a group", steps: ["Tap Edit on a customer", "Tick a group and save"] },
        },
      },
    },
    Admin: {
      dashboard: {
        title: "Sales for every branch",
        hint: "The whole shop at a glance",
        flows: {
          period: { title: "Pick a period and branch", steps: ["Open the dashboard", "Pick a period, or one branch"] },
          customers: { title: "The customer side", steps: ["Switch to the Customers tab", "See best sellers, regulars and segments"] },
        },
      },
      slips: {
        title: "Check transfer slips",
        hint: "The system checks first; confirm in one click",
        flows: {
          confirm: { title: "Confirm a payment", steps: ["Open Payments; slips to check are on top", "Tap a row to see the slip beside the amount due", "Tap Confirm payment"] },
          reject: { title: "Reject a short slip", steps: ["Tap Reject on a waiting slip", "Edit the reason and missing amount, then confirm"] },
        },
      },
      orders: {
        title: "Orders at every branch",
        hint: "See every order, filter by branch",
        flows: {
          status: { title: "Browse by status", steps: ["Open Orders and tap a status tile", "Tap an order to move it along or edit it"] },
          export: { title: "Export to Excel", steps: ["Filter the list", "Tap Export and choose Excel or CSV"] },
          import: { title: "Import old orders from a file", steps: ["Tap Import and download the template", "Upload, match the columns and read the result"] },
        },
      },
      trips: {
        title: "Delivery trips",
        hint: "Put the orders to deliver on each trip",
        flows: {
          plan: { title: "Create a trip and add orders", steps: ["Tap Create trip; pick the day, vehicle type and the estimated time", "Tap Add to trip on an order waiting for a trip (part of an order is fine)", "Watch the weight and size bars against the vehicle; a red warning shows when over, but the trip can still leave"] },
          time: { title: "How long a trip takes", steps: ["Once orders are on the trip, the system suggests the time from the distance to the farthest stop", "Tap Use suggestion to take it", "When a vehicle type has no hours left that day, no more trips can be made"] },
          send: { title: "Send out and finish", steps: ["Move the orders to Preparing first", "Tap Send out; customers are told it is on its way", "When delivered, tap All delivered; the orders are completed"] },
        },
      },
      items: {
        title: "Items, prices and stock",
        hint: "General and contractor prices",
        flows: {
          create: { title: "Add a new item", steps: ["Tap Add item; enter name, unit and SKU", "Enter general and contractor prices", "Enter opening stock per branch and save"] },
          price: { title: "Change a price", steps: ["Open an item and change the price", "The contractor price cannot be above the general one"] },
          stock: { title: "Set the low-stock alert", steps: ["In the item form set an alert level per branch", "Low items show a badge on the menu"] },
          size: { title: "Add weight and size to an item", steps: ["In the item form, Weight and size card: enter what one unit weighs and measures", "If it needs a crane truck, switch on Needs a crane truck", "The trips board uses it to see whether a vehicle is full"] },
        },
      },
      branches: {
        title: "Branches",
        hint: "Hours, transfer accounts and delivery",
        flows: {
          hours: { title: "Set opening hours", steps: ["Pick a branch, the Hours tab", "Set open, close and breaks for each day"] },
          delivery: { title: "Delivery settings", steps: ["Delivery tab: price per km or per area", "Set the branch delivery period (fastest to slowest, in days)", "Add the delivery areas and each one's distance or fee"] },
          promo: { title: "Set a delivery promotion", steps: ["Pick a branch, the Delivery promotions tab; see the examples: running, not started and ended", "Tap Add promotion; enter the spend, how many km are free and the days (optional)", "Under \"Leave some items out of the spend\" pick items that should not count, such as cement or rebar (customers can still buy them)", "Add several; when a customer qualifies for more than one, the farthest free delivery wins"] },
          accounts: { title: "Transfer accounts and PromptPay", steps: ["Payment tab: add several accounts", "One is active at a time; customers see that one"] },
        },
      },
      vehicles: {
        title: "Vehicle types",
        hint: "The vehicles the shop has, trips a day and what they carry",
        flows: {
          types: { title: "Set a vehicle type", steps: ["Tap Add vehicle type; enter the name, how many vehicles and trips a day", "Optionally set working hours per vehicle a day, and the weight, volume and length it carries", "Shared by all branches, or keep a type for one branch"] },
          example: { title: "See what a vehicle can carry", steps: ["Scroll to the bottom of the page, Vehicle capacity example", "Pick an item and a quantity", "See how many each vehicle type takes and how full it gets"] },
        },
      },
      staff: {
        title: "Staff accounts",
        hint: "Roles and branches",
        flows: {
          add: { title: "Add a staff member", steps: ["Tap Add staff; enter name and email", "Pick a role and the branches they cover"] },
          password: { title: "First password", steps: ["The system creates a first password, shown once", "They must change it on first sign-in"] },
        },
      },
      customers: {
        title: "Customers and segments",
        hint: "Group and look after accounts",
        flows: {
          segments: { title: "Create a segment", steps: ["Tap Manage segments and add one", "Staff can then tag customers with it"] },
          disable: { title: "Disable an account", steps: ["Open a customer and tap Disable", "They can no longer sign in and are signed out"] },
        },
      },
    },
  },
}
