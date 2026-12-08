// Shop information pages for the fictional Lantern Cove Tackle storefront.
// Plain data only: the storefront build renders these pages and adds any links.
// The first paragraph of each section is written to stand alone so it can be quoted exactly.

export const shopPages = [
  {
    slug: 'about',
    path: '/about/',
    title: 'About Lantern Cove Tackle',
    summary: 'Lantern Cove Tackle is a fictional coastal tackle shop used to demonstrate a cited shopping assistant.',
    sections: [
      {
        heading: 'Who we are',
        paragraphs: [
          'Lantern Cove Tackle is a fictional coastal tackle shop created for a software demonstration. It is not a real business, and no orders, payments or shipments are handled through this site.',
          'The shop is imagined as a small retailer near a working harbor, stocking practical gear for anglers who fish from banks, piers and jetties rather than from boats.',
        ],
      },
      {
        heading: 'What we stock',
        paragraphs: [
          'The catalog carries rods, reels, starter kits, line, terminal tackle, lures, tools and storage for freshwater and saltwater fishing.',
          'Each product page lists specifications, what is included, current sample stock and a short fishing tip. Prices and stock levels are example values for the demonstration.',
        ],
      },
      {
        heading: 'The shopping guide',
        paragraphs: [
          'The assistant answers questions about products and shop policies and cites the pages it used. It declines requests that are unrelated to fishing tackle or the shop.',
          'The guide can suggest adding a product to your cart, but the cart changes only after you press the confirmation button in its reply. Product pages remain the authoritative source for specifications, price and stock.',
        ],
      },
    ],
  },
  {
    slug: 'shipping',
    path: '/shipping/',
    title: 'Shipping',
    summary: 'An example shipping policy for a fictional shop. This demonstration takes no orders or payments and ships nothing.',
    sections: [
      {
        heading: 'Example policy only',
        paragraphs: [
          'This is an example shipping policy for a fictional shop. Lantern Cove Tackle takes no orders or payments, and nothing is shipped from this site.',
          'The storefront ends at the cart. The figures below show how a small tackle retailer might describe its shipping terms.',
        ],
      },
      {
        heading: 'Rates',
        paragraphs: [
          'In this example policy, standard shipping to the contiguous United States costs $6.95 per order and is free on orders of $75 or more.',
          'The free-shipping threshold would apply to the merchandise subtotal before any taxes. For example, a single Bank Bass Spinning Kit at $64 would ship for $6.95, while two kits at $128 would ship free.',
        ],
      },
      {
        heading: 'Delivery times',
        paragraphs: [
          'In this example policy, orders are processed in 1–2 business days and standard shipments then take 3–6 business days in transit.',
          'Processing would begin on the next business day for orders placed on weekends or holidays. Transit times are estimates and are not guaranteed.',
        ],
      },
      {
        heading: 'Destinations',
        paragraphs: [
          'The example policy covers standard shipping to addresses in the contiguous United States only.',
          'Shipping to Alaska, Hawaii, U.S. territories and international addresses is not described in this example.',
        ],
      },
    ],
  },
  {
    slug: 'returns',
    path: '/returns/',
    title: 'Returns',
    summary: 'An example returns policy for a fictional shop. This demonstration takes no orders or payments, so there is nothing to return.',
    sections: [
      {
        heading: 'Example policy only',
        paragraphs: [
          'This is an example returns policy for a fictional shop. Lantern Cove Tackle takes no orders or payments, so no purchases can be returned or refunded.',
          'The terms below show how a small tackle retailer might describe its returns process.',
        ],
      },
      {
        heading: 'Return window',
        paragraphs: [
          'In this sample policy, unused merchandise in its original packaging can be returned within 30 days of delivery.',
          'Unused means the item has not been rigged, cast or exposed to water. Line that has been removed from its spool would not qualify.',
        ],
      },
      {
        heading: 'How a return would work',
        paragraphs: [
          'Under the sample policy, a shopper would request a return before sending an item back, and a refund would go to the original payment method after the item is inspected.',
          'The sample policy does not cover return shipping costs, exchanges or warranty claims.',
        ],
      },
    ],
  },
  {
    slug: 'privacy',
    path: '/privacy/',
    title: 'Privacy',
    summary: 'How this demonstration storefront and its shopping guide handle your cart, your chat messages and your requests.',
    sections: [
      {
        heading: 'What this sample collects',
        paragraphs: [
          'This sample storefront has no accounts and does not collect payment or shipping details. Please do not enter personal information in the chat.',
          'The site does not ask for your name, email address or phone number, and there is no checkout.',
        ],
      },
      {
        heading: 'Your cart',
        paragraphs: [
          'Your cart is stored only in your browser’s local storage and is not sent to the server.',
          'Clearing your browser’s site data empties the cart. Carts are not shared between browsers or devices.',
        ],
      },
      {
        heading: 'Chat conversations',
        paragraphs: [
          'Each chat uses a random conversation ID, and the conversation expires 24 hours after it starts.',
          'The conversation is stored in a Cloudflare Durable Object that schedules deletion when the chat expires. The browser keeps a copy of the visible chat, conversation ID and any pending message in this tab’s session storage so you can move between store pages or reload. Your browser may also restore or duplicate that copy with the tab. Choosing New chat clears it in the current tab. The guide clears it when it detects expiry.',
          'Anyone who has a conversation ID can continue that conversation, which is another reason not to share personal information in the chat.',
        ],
      },
      {
        heading: 'Services that process your messages',
        paragraphs: [
          'When the guide uses Cloudflare AI Search, it sends your question and recent shop context to that service. For some policy or buying questions, the guide can use bundled public policies, product details, or buying guidance directly.',
          'DeepSeek receives your question, relevant chat context and any reference text used for the reply. A draft check sends the proposed reply and any excerpts it cites. DeepSeek may cache repeated parts of a prompt, including bundled shop information. Casual conversation uses DeepSeek without a catalog lookup.',
          'A locally run copy can use bundled catalog data and mock replies to process chat locally.',
        ],
      },
      {
        heading: 'Abuse protection',
        paragraphs: [
          'Anyone can open the public guide. The server limits new chats and messages by IP address and applies daily limits for starting chats and using search or the AI model.',
          'Daily limits apply per IP address and across all visitors. IPv6 addresses on the same /64 network share limits. The chat budget stores a pseudonymous key derived from the address or its IPv6 network.',
        ],
      },
    ],
  },
  {
    slug: 'contact',
    path: '/contact/',
    title: 'Contact and help',
    summary: 'Lantern Cove Tackle is fictional and has no customer service team. Use these notes to solve common problems with the demonstration.',
    sections: [
      {
        heading: 'Getting help',
        paragraphs: [
          'Lantern Cove Tackle is a fictional shop with no customer service team, phone line, email inbox or physical store.',
          'For questions about the products in this catalog, open Ask the guide. Product pages list full specifications, prices and sample stock.',
        ],
      },
      {
        heading: 'Messages fail or the guide stops responding',
        paragraphs: [
          'If a message fails because of a connection problem, use the Retry button to send the same message again without creating a duplicate.',
          'Requests can be paused briefly when too many messages are sent in a short period, or until the next UTC day when a daily limit is reached. Messages are limited to 1,000 characters, and each chat holds up to 30 messages.',
          'Conversations are deleted after 24 hours. If the guide reports that a conversation was not found, choose New chat and ask again.',
        ],
      },
      {
        heading: 'Cart problems',
        paragraphs: [
          'The guide only changes your cart after you press the Add button in its reply, so a suggested product will not appear in the cart until you confirm it.',
          'The cart lives in your browser, so it will be empty in another browser, on another device, in a private window that has been closed, or after clearing site data. The cart cannot hold more of a product than its listed sample stock.',
        ],
      },
      {
        heading: 'Project feedback',
        paragraphs: [
          'This storefront is a sample from an open-source Cloudflare chatbot project, and feedback about the demonstration can be left on the project’s GitHub repository.',
          'Repository issues: https://github.com/jaredchu/ai-workflow-chatbot/issues',
        ],
      },
    ],
  },
];
