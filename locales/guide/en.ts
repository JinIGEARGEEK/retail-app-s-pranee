export default {
  pageTitle: 'Demo contents',
  heading: 'Demo contents',
  description: 'Follow the steps one by one, and tap a button to open that page (all data is fictional)',
  playingAs: 'You are trying it as',
  roles: { Customer: 'Customer', Staff: 'Branch staff', Admin: 'Admin' },
  go: 'Try this page',
  result: 'What you will see',
  seeResult: 'See the result',
  pkg: { both: 'Both packages', recommended: 'Recommended only', addon: 'Add-on (not in the base price)' },
  seeOrder: 'See the "{status}" order',
  seeCart: 'See the example cart at checkout',
  seeAt: {
    orders: 'See the orders list', dashboard: 'See the dashboard', customers: 'See the customer page', items: 'See the item page', trips: 'See the delivery trips',
    branches: 'See the branch page', vehicles: 'See the vehicles page', staff: 'See the staff page', payments: 'See the payments', shop: 'See the shop',
    account: 'See the profile', checkout: 'See checkout', home: 'See the home page',
  },
  visited: 'Tried',
  progress: 'Tried {done} of {total}',
  showSteps: 'Show steps ({total})',
  hideSteps: 'Hide steps',
  backToDemo: 'Back to the demo {role}',
  reset: {
    button: 'Reset demo data',
    title: 'Reset demo data',
    description: 'Orders, stock and the cart you tried go back to the starting data, and the "Tried" progress is cleared',
    confirm: 'Reset',
  },
  noResult: 'There is no example of this in the demo data yet',
  resultNote: 'No time to try it yourself? Read the "What you will see" line under each topic to know what the system does.',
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
          pickup: { title: "Order and pick up at the branch", steps: ["Pick a branch and tap Add on an item", "Open the cart and choose pickup", "Transfer the amount (scan the QR) and attach the slip"], result: "The order shows Pending review, the shop sees it at once and prepares it; you collect it at the branch." },
          delivery: { title: "Have it delivered", steps: ["Put items in the cart and choose Delivery", "Pick the delivery area; see the fee and the branch delivery period", "Pick the day you want it (optional); days when every vehicle is booked cannot be picked", "Read the \"Spend … more for free delivery\" line and try to reach the promotion"], result: "You see the delivery fee for the area, the delivery period and the days you can pick; the fee drops once the promotion is reached." },
          promo: { title: "Try a delivery promotion (some items do not count)", steps: ["Pick สาขาบ้านพลับ, put cement or rebar in the cart until it passes ฿10,000, then choose Delivery", "The fee does not drop, because cement and rebar do not count toward the promotion", "Add other items, such as paint or cable, until what counts reaches ฿10,000; the fee drops with the first 30 km free"], result: "Cement and rebar do not count toward the promotion; other items must reach the spend to get the first 30 km free." },
          later: { title: "Order now, pay later", steps: ["Order without attaching a slip", "The order shows Awaiting payment and the shop holds the items", "Open the order and send the slip when ready"], result: "The order shows Awaiting payment, the shop holds the items, and you can pay later from the order page." },
          custom: { title: "Order a cut-to-size item (made to order)", steps: ["Pick a branch, open the Made to order category and tap Choose size on the glass or the angle iron", "Enter the width, height or length, pick the options (such as thickness) and the quantity: the price works out at once", "Add to cart: each size or pick is its own line. Then check out as usual"], result: "You see a price for the size you entered, there is no stock to wait for, and the order shows a line with the size and options picked." },
          contractor: { title: "Contractor price (signs in as a contractor)", steps: ["The demo signs in as a contractor customer", "The same items cost less than for a general customer", "The order is labelled as charged at the contractor price"], result: "You see the contractor price, lower than the general one, and the order is marked as contractor pricing." },
          browse: { title: "See branch details, search and pick items", steps: ["On the home page tap a branch's info button: address, phone, map and today's opening hours", "Pick an open branch, then search by name or code, or choose a category", "See the photo, price, unit and what is left. Sold-out items carry a tag"], result: "You see that branch's items and stock, cannot order more than is there, and the branch is remembered next time." },
          tax: { title: "Ask for a full tax invoice", steps: ["Put items in the cart and go to checkout", "Tick Request a full tax invoice", "Enter the name, the 13-digit tax ID and the address"], result: "The tax ID format is checked, kept on the order, and the full tax invoice is issued once the shop confirms the order." },
          approval: { title: "An order over the shop's limit waits for approval (special order)", steps: ["Pick the Ban Phlap branch, put in 150 or more bags of cement and place the order", "Checkout says the order waits for the shop to approve, with no transfer needed yet", "Track it under My orders: the first step is Waiting for approval. Once an admin approves it, pay as usual"], result: "The order shows Waiting for approval, the shop holds the items, and you do not pay yet." },
        },
      },
      track: {
        title: "Track your orders",
        hint: "See which step an order is on",
        flows: {
          pay: { title: "An order to pay", steps: ["Open Orders, the Needs you section", "Tap the blue button on the order to pay and send the slip"], result: "You pay and send the slip from the order page, and the order moves to Pending review." },
          rejected: { title: "Slip rejected, send again", steps: ["Open an order marked Slip rejected", "Read the reason and the missing amount", "Transfer the rest and send a new slip"], result: "After you send a new slip the order goes back to Pending review and the team checks it again." },
          receipt: { title: "Status, trip and receipt", steps: ["Open an order the shop has confirmed; see each step", "A delivery order the shop has put on a vehicle shows its Delivery trip: vehicle type and day", "Tap Receipt to view and print", "See the tracking number once it ships"], result: "You see each status step, the order's delivery trip, a printable receipt and the tracking number." },
          again: { title: "Order again", steps: ["Open a finished order", "Tap Order again to refill the cart at today's prices"], result: "A new cart with the same items at today's prices, ready to order." },
          cancel: { title: "Cancel an order that is not paid yet", steps: ["Open an order that is Awaiting payment, Awaiting payment check or Payment rejected", "Tap Cancel order and give a reason"], result: "The order shows Cancelled with the reason, and the stock goes back to the branch by itself." },
          bell: { title: "The notification bell", steps: ["Look at the bell at the top of the screen: the number is what you have not read", "Tap the bell, read one by one or mark all as read", "Tap a message to open that order"], result: "Every time the shop changes a status there is a message in the bell (and one in LINE if LINE is linked)." },
        },
      },
      account: {
        title: "Profile and LINE",
        hint: "My settings",
        flows: {
          branch: { title: "Set your regular branch", steps: ["Open Profile and tap Regular branch", "Pick a branch; it follows you to any phone", "Go home to see it on top"], result: "The home page lists your branch first, and it is remembered even on another device." },
          line: { title: "Link LINE", steps: ["Tap Link LINE on your profile", "Tap Allow on the simulated LINE page", "The shop then updates you on LINE"], result: "The profile shows LINE is linked, and the shop can tell you the order status on LINE." },
          register: { title: "Sign up as a new customer", steps: ["The demo signs you out and opens the sign-up page", "Enter name, phone, email and password", "Tap Sign up: you are signed in at once"], result: "The email must be new and the phone number well formed, then you are signed in and stay signed in." },
        },
      },
    },
    Staff: {
      slips: {
        title: "Check transfer slips",
        hint: "See the slip beside the amount due, then confirm or reject",
        flows: {
          confirm: { title: "Confirm a payment", steps: ["Open Payments; slips to check are on top", "Tap a row to see the slip beside the amount due", "Tap Confirm payment"], result: "The order moves to Confirmed and the customer is notified at once." },
          reject: { title: "Reject a short slip", steps: ["Tap Reject on a waiting slip", "Edit the reason and the missing amount", "The customer sees what still needs paying"], result: "The customer sees the reason and the amount still to pay, then sends a new slip." },
          cash: { title: "The customer paid in cash at the shop", steps: ["Open an order that is Awaiting payment", "Tap Confirm payment, no slip needed"], result: "The order becomes Order accepted and the system records who confirmed it and when." },
          auto: { title: "Automatic slip check result (EasySlip)", steps: ["Open Payments and tap a row waiting to be checked", "Read the slip check: amount does not match, wrong receiver or duplicate slip", "Staff still confirm or reject themselves"], result: "You see the slip check with its reason, which makes checking faster (an add-on, not in the base price)." },
        },
      },
      orders: {
        title: "Manage orders",
        hint: "The customer is told every time",
        flows: {
          pickup: { title: "A pickup order", steps: ["Open a confirmed order", "Move it step by step: preparing, ready, completed"], result: "The order moves step by step to Completed, and the customer is told at every step." },
          ship: { title: "A delivery, and the LINE preview", steps: ["Tap Out for delivery and choose store vehicle or carrier", "Enter the tracking number for a carrier", "Tap LINE preview to see the customer's message"], result: "The order is Out for delivery; the customer sees the vehicle or tracking number, and you see the LINE message that goes out." },
          cancel: { title: "Cancel with a reason", steps: ["Open an open order and tap Cancel order", "Give a reason; the stock goes back"], result: "The order is Cancelled with its reason, and the items go back into stock." },
          edit: { title: "Change the items", steps: ["Open an order not yet paid and tap Edit", "Change quantity or price; totals and stock are recalculated"], result: "The items and total are recalculated and stock moves by the difference." },
          contact: { title: "Fix the contact, address and wanted date", steps: ["Open an order that is not closed and tap Edit", "Change the contact name, delivery address, wanted date, note or tax invoice details", "Save"], result: "The order's details change, but items, prices and totals do not. If they are wrong, cancel and order again." },
          team: { title: "Internal note and team chat", steps: ["Open an order and look at the Team section", "Pin a note or write a message to your colleagues"], result: "Colleagues see the note and messages. The customer never sees this part." },
          receipt: { title: "Print the receipt or tax invoice", steps: ["Open an order the shop has confirmed", "Tap Receipt and print"], result: "You get an A4 document with VAT split out, the short form or the full tax invoice according to what the customer entered." },
        },
      },
      create: {
        title: "Create an order for a customer",
        hint: "Walk-in or phone orders",
        flows: {
          paid: { title: "Paid at the shop", steps: ["Tap Create order and search for the customer", "Pick items, quantity and how it is received", "Choose Paid at the shop and save; it starts as Confirmed"], result: "An order in the customer's name, already Confirmed and ready to prepare." },
          manual: { title: "An item not in the list", steps: ["On the create page tap Add manual line", "Enter name, unit and price", "It does not use stock and is not in item reports"], result: "The order carries your hand-typed line, with no stock deducted." },
          custom: { title: "A made-to-order item in the order", steps: ["On the create page search for glass or angle iron and tap Choose size", "Enter the size and options: the price follows the customer's price list", "Save the order. Made-to-order items do not use stock"], result: "The order carries a cut-to-size item with its size and options line, and no stock is deducted." },
        },
      },
      trips: {
        title: "Delivery trips",
        hint: "Put the orders to deliver on each trip",
        flows: {
          plan: { title: "Create a trip and add orders", steps: ["Tap Create trip; pick the day, vehicle type and the estimated time", "Tap Add to trip on an order waiting for a trip (part of an order is fine)", "Watch the weight and size bars against the vehicle; a red warning shows when over, but the trip can still leave"], result: "The trip lists the orders on it with weight and size bars against the vehicle, and warns when over." },
          time: { title: "How long a trip takes", steps: ["Once orders are on the trip, the system suggests the time from the distance to the farthest stop", "Tap Use suggestion to take it", "When a vehicle type has no hours left that day, no more trips can be made"], result: "The trip has a time based on distance, and the system keeps the vehicle's total hours for the day within its limit." },
          send: { title: "Send out and finish", steps: ["Move the orders to Preparing first", "Tap Send out; customers are told it is on its way", "When delivered, tap All delivered; the orders are completed"], result: "The customer is told it is on its way, and the orders complete when you tap All delivered." },
        },
      },
      items: {
        title: "Items and stock",
        hint: "Stock is per branch",
        flows: {
          receive: { title: "Receive stock", steps: ["Open Items and an item", "Tap Receive and enter the quantity", "See the stock history below"], result: "Stock goes up and the receipt is recorded in the history." },
          count: { title: "Count and correct", steps: ["Open an item and tap Edit quantity", "Enter what you counted; the difference is recorded"], result: "Stock equals what you counted, and the difference is recorded in the history." },
        },
      },
      dashboard: {
        title: "See sales",
        hint: "Your branch at a glance",
        flows: {
          period: { title: "Pick a period", steps: ["Open the dashboard; see Needs doing now", "Pick 7 or 30 days, or your own dates"], result: "You see sales, orders and what needs doing for the period you picked." },
          customers: { title: "The customer side", steps: ["Switch to the Customers tab", "See new, returning and regular customers"], result: "You see new customers, repeat customers and regulars of the branch." },
        },
      },
      customers: {
        title: "Customers",
        hint: "History and team notes",
        flows: {
          note: { title: "Add a note", steps: ["Open Customers and a customer", "Add a note; the team sees it, the customer does not"], result: "The note is pinned on the customer page; the team sees it, the customer does not." },
          tag: { title: "Tag a group", steps: ["Tap Edit on a customer", "Tick a group and save"], result: "The customer carries the segment tag, and you can filter the list by segment." },
          edit: { title: "Fix a customer's name, phone and email", steps: ["Open the customer page and tap Edit", "Change the name, phone or sign-in email and save"], result: "The customer's details change. Past orders keep the details they had." },
        },
      },
    },
    Admin: {
      dashboard: {
        title: "Sales for every branch",
        hint: "The whole shop at a glance",
        flows: {
          period: { title: "Pick a period and branch", steps: ["Open the dashboard", "Pick a period, or one branch"], result: "You see sales for all branches or one, compared with the period before." },
          customers: { title: "The customer side", steps: ["Switch to the Customers tab", "See best sellers, regulars and segments"], result: "You see best sellers, regulars and the share of each customer segment." },
        },
      },
      slips: {
        title: "Check transfer slips",
        hint: "The system checks first; confirm in one click",
        flows: {
          confirm: { title: "Confirm a payment", steps: ["Open Payments; slips to check are on top", "Tap a row to see the slip beside the amount due", "Tap Confirm payment"], result: "The order moves to Confirmed and the customer is notified at once." },
          reject: { title: "Reject a short slip", steps: ["Tap Reject on a waiting slip", "Edit the reason and missing amount, then confirm"], result: "The customer sees the reason and the amount still to pay, then sends a new slip." },
          auto: { title: "Automatic slip check result (EasySlip)", steps: ["Open Payments and tap a row waiting to be checked", "Read the slip check: amount does not match, wrong receiver or duplicate slip", "The admin or staff still confirm or reject themselves"], result: "You see the slip check with its reason, which makes checking faster (an add-on, not in the base price)." },
        },
      },
      orders: {
        title: "Orders at every branch",
        hint: "See every order, filter by branch",
        flows: {
          status: { title: "Browse by status", steps: ["Open Orders and tap a status tile", "Tap an order to move it along or edit it"], result: "Only orders in the chosen status, from every branch, and you can move them on." },
          export: { title: "Export to Excel", steps: ["Filter the list", "Tap Export and choose Excel or CSV"], result: "You get an Excel or CSV file of the filtered list." },
          import: { title: "Import old orders from a file", steps: ["Tap Import and download the template", "Upload, match the columns and read the result"], result: "The old orders come in, with a summary of new, updated and skipped, and a file of the problem rows." },
          approve: { title: "Approve or decline a special order", steps: ["Tap the orange number on the menu, or filter Waiting for approval", "Open the order and see which limit it reached (total or quantity over what the branch set)", "Tap Approve, or Decline with a reason"], result: "Approved: the customer can pay. Declined: the items go back to stock. Only an admin can decide." },
        },
      },
      trips: {
        title: "Delivery trips",
        hint: "Put the orders to deliver on each trip",
        flows: {
          plan: { title: "Create a trip and add orders", steps: ["Tap Create trip; pick the day, vehicle type and the estimated time", "Tap Add to trip on an order waiting for a trip (part of an order is fine)", "Watch the weight and size bars against the vehicle; a red warning shows when over, but the trip can still leave"], result: "The trip lists the orders on it with weight and size bars against the vehicle, and warns when over." },
          time: { title: "How long a trip takes", steps: ["Once orders are on the trip, the system suggests the time from the distance to the farthest stop", "Tap Use suggestion to take it", "When a vehicle type has no hours left that day, no more trips can be made"], result: "The trip has a time based on distance, and the system keeps the vehicle's total hours for the day within its limit." },
          send: { title: "Send out and finish", steps: ["Move the orders to Preparing first", "Tap Send out; customers are told it is on its way", "When delivered, tap All delivered; the orders are completed"], result: "The customer is told it is on its way, and the orders complete when you tap All delivered." },
        },
      },
      items: {
        title: "Items, prices and stock",
        hint: "General and contractor prices",
        flows: {
          create: { title: "Add a new item", steps: ["Tap Add item; enter name, unit and SKU", "Enter general and contractor prices", "Enter opening stock per branch and save"], result: "The new item appears in the shop; customers can order it up to each branch's stock." },
          price: { title: "Change a price", steps: ["Open an item and change the price", "The contractor price cannot be above the general one"], result: "Customers see the new price at once; contractors see their own price." },
          stock: { title: "Set the low-stock alert", steps: ["In the item form set an alert level per branch", "Low items show a badge on the menu"], result: "Items running low show a warning badge on that branch's menu." },
          size: { title: "Add weight and size to an item", steps: ["In the item form, Weight and size card: enter what one unit weighs and measures", "If it needs a crane truck, switch on Needs a crane truck", "The trips board uses it to see whether a vehicle is full"], result: "Trips work out this item's weight and size and warn when a vehicle is not enough." },
          custom: { title: "Add a made-to-order item (cut to size)", steps: ["Open the Made to order tab and tap Add made-to-order item", "Choose how it is priced: per piece, per metre or per square metre, with the smallest and largest size (cm)", "Add options such as thickness, the extra price of each, and the days it takes to make", "Tap Try it to enter a size and see the price before saving"], result: "The item appears in its own tab with no stock and no stock alerts, and customers can choose a size straight away." },
          initial: { title: "Set opening stock and alert level for each branch", steps: ["In the item form, Stock section, enter the opening quantity of each branch", "Enter Alert at for each branch"], result: "When an item is left at that level, a number on the menu warns about it, branch by branch." },
          import: { title: "Import and export items with Excel or CSV", steps: ["Tap Import and download the template to fill in", "Upload the file, match the columns and read the 5-row preview with its checks", "Confirm. Problem rows are not imported and can be downloaded to fix", "Tap Export to download the list with the filters you chose"], result: "A new code creates an item, an existing code updates it, and the exported file can be edited and imported back." },
        },
      },
      branches: {
        title: "Branches",
        hint: "Hours, transfer accounts and delivery",
        flows: {
          hours: { title: "Set opening hours", steps: ["Pick a branch, the Hours tab", "Set open, close and breaks for each day"], result: "Customers see the branch hours and cannot pick a delivery day when it is closed." },
          delivery: { title: "Delivery settings", steps: ["Delivery tab: price per km or per area", "Set the branch delivery period (fastest to slowest, in days)", "Add the delivery areas and each one's distance or fee"], result: "Checkout shows the delivery areas, the fee and the branch delivery period." },
          promo: { title: "Set a delivery promotion", steps: ["Pick a branch, the Delivery promotions tab; see the examples: running, not started and ended", "Tap Add promotion; enter the spend, how many km are free and the days (optional)", "Under \"Leave some items out of the spend\" pick items that should not count, such as cement or rebar (customers can still buy them)", "Add several; when a customer qualifies for more than one, the farthest free delivery wins"], result: "Customers see \"Spend … more for free delivery\", and the fee drops once the spend is reached." },
          accounts: { title: "Transfer accounts and PromptPay", steps: ["Payment tab: add several accounts", "One is active at a time; customers see that one"], result: "Customers pay into the active account and can scan the PromptPay QR." },
          create: { title: "Add a branch and close it to orders", steps: ["Tap Add branch and enter name, address, phone and a map link", "Close a branch with the Open for orders switch instead of deleting it"], result: "Customers do not see a closed branch and cannot order there. A branch that has orders cannot be deleted, and one must stay open." },
          approval: { title: "Set the limits for special orders that need approval", steps: ["Open a branch and go to the Special orders tab", "Enter a minimum total, a minimum quantity, or rules for several items added together", "Save"], result: "A customer's order over any one limit waits for an admin to approve it." },
        },
      },
      vehicles: {
        title: "Vehicle types",
        hint: "The vehicles the shop has, trips a day and what they carry",
        flows: {
          types: { title: "Set a vehicle type", steps: ["Tap Add vehicle type; enter the name, how many vehicles and trips a day", "Optionally set working hours per vehicle a day, and the weight, volume and length it carries", "Shared by all branches, or keep a type for one branch"], result: "Trips can use this vehicle type, and the system counts the trips and hours left that day." },
          example: { title: "See what a vehicle can carry", steps: ["Scroll to the bottom of the page, Vehicle capacity example", "Pick an item and a quantity", "See how many each vehicle type takes and how full it gets"], result: "You see how many units of an item each vehicle type takes, and what limits it." },
        },
      },
      staff: {
        title: "Staff accounts",
        hint: "Roles and branches",
        flows: {
          add: { title: "Add a staff member", steps: ["Tap Add staff; enter name and email", "Pick a role and the branches they cover"], result: "The new staff member can sign in and sees only the branches given." },
          password: { title: "First password", steps: ["The system creates a first password, shown once", "They must change it on first sign-in"], result: "The staff member signs in with the first password and must set a new one at once." },
        },
      },
      customers: {
        title: "Customers and segments",
        hint: "Group and look after accounts",
        flows: {
          segments: { title: "Create a segment", steps: ["Tap Manage segments and add one", "Staff can then tag customers with it"], result: "The new segment can tag customers and shows its share on the dashboard." },
          disable: { title: "Disable an account", steps: ["Open a customer and tap Disable", "They can no longer sign in and are signed out"], result: "The customer can no longer sign in or place new orders." },
          import: { title: "Import and export customers", steps: ["Tap Import and download the template to fill in", "Match the columns, check and confirm", "Tap Export to download the list with the filters you chose"], result: "New customers get a one-time password, and existing ones (same email) are updated." },
        },
      },
    },
  },
}
