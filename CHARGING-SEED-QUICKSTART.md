# ⚡ Charging System Development Seed - Quick Start

## 🚀 Quick Setup (4 steps)

### 1. Run the seed migration
```bash
cd apps/api
npm run migration:run
```

### 2. Set up test account passwords
```bash
npm run setup:test-passwords
```

### 3. Verify the seed was successful
```bash
npm run seed:verify
```

### 4. Start testing!

Login with any of these test accounts:
- **Admin**: `admin@mezzo.test` / `password123`
- **Staff**: `staff@mezzo.test` / `password123`  
- **Customers**: `customer1@mezzo.test` / `password123` (and customer2, customer3)

## 🎯 What You Can Test Now

### Customer Flow
1. Login as `customer1@mezzo.test`
2. Browse available powerbanks at `/browse` (18 available!)
3. Scan a QR code at `/scan` (use powerbank number like `YTH-001`)
4. Rent a powerbank (₦600 charge, balance: ₦5000 → ₦4400)
5. View your active rental
6. Return the powerbank

### Admin Flow
1. Login as `admin@mezzo.test`
2. View dashboard at `/admin/dashboard`
3. See all shops, powerbanks, and rentals
4. Monitor revenue and system health

### Staff Flow
1. Login as `staff@mezzo.test`
2. Manage Yaba Tech Hub inventory
3. Process returns
4. Mark powerbanks for maintenance

## 📊 Test Data Created

### Users (5)
- 1 Admin, 1 Staff, 3 Customers
- **Customer balances**: ₦5,000 each (pre-funded and confirmed ✅)
- 2 customers have active rentals

### Shops (3)
- **Yaba Tech Hub**: 10 powerbanks (7 available, 2 rented, 1 maintenance)
- **VI Shopping Mall**: 8 powerbanks (6 available, 2 rented)
- **Ikeja Airport**: 5 powerbanks (all available)

### Active Rentals (2)
- Customer2: 2 hours into rental, 22 hours remaining (₦600 base charge applied)
- Customer3: 20 hours into rental, 4 hours remaining (₦600 base charge applied)

### Pricing
- Base rate: **₦600** for 24 hours (60000 kobo in database)
- Overage: **₦25/hour** (2500 kobo)
- Max overage: **₦600** (60000 kobo)

## 🧪 Test Scenarios

### ✅ Happy Path
- Rent → Use → Return on time → ₦600 total charge

### ⏰ Overage Testing
- Adjust `due_at` to past timestamp
- Return late
- Verify ₦25/hour overage (max ₦600)

### 💰 Insufficient Balance
- Use up customer's balance
- Try to rent another powerbank
- Verify error handling

### 🔄 Multiple Rentals
- One customer rents multiple powerbanks
- Track separate due dates

### 🏪 Cross-Shop Returns
- Rent from Yaba
- Return to VI Shopping Mall

## 🔧 Troubleshooting

### Seed already ran?
The seed is idempotent - safe to run multiple times. It uses `ON CONFLICT DO NOTHING`.

### Need to reset?
```bash
npm run migration:revert
npm run migration:run
```

### Verify data manually
```bash
# Connect to database
psql -U postgres -d mezzo_dev

# Check users
SELECT email, role FROM users WHERE email LIKE '%@mezzo.test';

# Check powerbanks
SELECT number, status FROM powerbanks WHERE number LIKE 'YTH-%';

# Check wallet balances (amounts are in kobo, so 500000 = ₦5,000)
SELECT ref, cached_balance FROM ledger_accounts WHERE ref LIKE 'USER:%';

# Check rental charges (60000 kobo = ₦600)
SELECT rental_id, charge_type, amount FROM rental_charges;
```

**Note**: All amounts in the database are stored in **kobo** (1/100th of a naira).
- Database: 500000 kobo = UI/API: ₦5,000
- Database: 60000 kobo = UI/API: ₦600

## 📚 Full Documentation

See `.agents/tasks/CHARGING-SYSTEM-SEED.md` for complete details on:
- All test accounts and credentials
- Database schema reference
- API endpoints to test
- Edge cases and advanced scenarios
- Integration details

## 🎉 You're Ready!

Your local environment now has everything needed to test the complete powerbank charging flow end-to-end. Happy testing! 🚀
