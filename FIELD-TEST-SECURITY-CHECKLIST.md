# Field Test Security Checklist

## Pre-Deployment Verification

### ✅ Implemented Security Features

#### 1. Input Validation
- [x] UUID validation on all ID parameters
- [x] String length limits (500 char max on text fields)
- [x] Zod schema validation on all request bodies
- [x] Email format validation
- [x] UUID format validation for resource IDs

#### 2. Rate Limiting
- [x] Checkout operations: 5 req/min, 5-min block
- [x] Checkin operations: 10 req/min
- [x] Auth endpoints: Protected by AuthRateLimitGuard
- [x] Redis-backed rate limiting (graceful degradation if Redis down)

#### 3. Access Control
- [x] Shop scoping for staff (can only access assigned shops)
- [x] Admin bypass for all shop restrictions
- [x] Role-based access control (@Roles decorator)
- [x] Resource ownership verification for rentals
- [x] Staff assignment validation

#### 4. Data Integrity
- [x] Pessimistic locking on checkout (prevents double-checkout)
- [x] Atomic transactions for critical operations
- [x] State machine validation for rentals
- [x] Powerbank status transition guards

#### 5. Audit & Logging
- [x] All state changes logged with actor ID
- [x] Shop context in audit logs
- [x] Structured logging for security events
- [x] No sensitive data in logs (passwords, tokens, full PII)

## Configuration Checklist

### Environment Variables
- [ ] `NEXT_PUBLIC_API_URL` - API endpoint URL
- [ ] `NEXT_PUBLIC_APP_URL` - App URL for QR codes
- [ ] `NEXT_PUBLIC_GOOGLE_CLIENT_ID` - Google OAuth (optional)
- [ ] `DATABASE_URL` - PostgreSQL connection
- [ ] `REDIS_URL` - Redis for rate limiting
- [ ] `JWT_SECRET` - Strong random secret (32+ chars)
- [ ] `JWT_REFRESH_SECRET` - Different from JWT_SECRET
- [ ] `S3_*` variables - File upload configuration

### Security Headers
- [ ] HTTPS enforced in production
- [ ] CORS configured (only allow your domains)
- [ ] Rate limit headers exposed
- [ ] Security headers (Helmet.js or equivalent)

### Database
- [ ] Connection pooling configured
- [ ] Indexes on frequently queried fields
- [ ] Backup strategy in place
- [ ] Point-in-time recovery enabled

## Field Test Monitoring

### Metrics to Watch
1. **Rate Limit Hits**
   - Alert if >10 blocks/hour
   - Investigate repeated blocks from same IP

2. **Failed Authorizations**
   - Track 403 responses
   - Alert on unusual patterns

3. **Checkout Failures**
   - Monitor PowerbankNotAvailableError
   - Check for race conditions

4. **Shop Access Violations**
   - Staff attempting cross-shop access
   - Unexpected permission denials

### Alerts to Set Up
- [ ] Database connection failures
- [ ] Redis connection failures  
- [ ] High rate of 500 errors
- [ ] Rate limit violations
- [ ] Failed checkout attempts
- [ ] Unauthorized access attempts

## Security Incident Response

### Level 1: Minor (Info)
- Single failed auth attempt
- Rate limit hit
- **Action**: Log and monitor

### Level 2: Moderate (Warning)
- Multiple failed auth attempts from same user
- Repeated rate limit violations
- Unusual access patterns
- **Action**: Temporary account lock, notify team

### Level 3: Critical (Error)
- SQL injection attempt detected
- Mass data access attempt
- Credential stuffing attack
- **Action**: Block IP, force logout, investigate immediately

## Testing Before Go-Live

### Manual Security Tests
1. **Authentication**
   - [ ] Try accessing protected endpoints without token
   - [ ] Try using expired token
   - [ ] Try accessing other users' resources

2. **Authorization**
   - [ ] Staff A tries to access Shop B's powerbanks
   - [ ] User tries to access admin endpoints
   - [ ] Verify shop assignments are enforced

3. **Rate Limiting**
   - [ ] Trigger rate limits (checkout 6 times in 1 min)
   - [ ] Verify block duration
   - [ ] Check graceful degradation if Redis down

4. **Input Validation**
   - [ ] Send malformed UUIDs
   - [ ] Send extremely long strings (>500 chars)
   - [ ] Try SQL injection patterns
   - [ ] Try XSS payloads

5. **Business Logic**
   - [ ] Try checking out same powerbank twice
   - [ ] Try returning someone else's rental
   - [ ] Try invalid state transitions

## Post-Launch Security Maintenance

### Daily
- Review security alerts
- Check for unusual patterns
- Monitor rate limit violations

### Weekly  
- Review audit logs
- Check for failed authorization attempts
- Verify staff assignments are current

### Monthly
- Security dependency updates
- Review and rotate secrets
- Audit user permissions
- Test backup restoration

## Known Limitations

### Current Gaps
1. **Email Verification**: Not enforced at registration (only at checkout)
2. **Photo Verification**: Can be bypassed with fake images
3. **Public Endpoints**: Available powerbanks list is public (by design)
4. **Rate Limiting**: Falls back to no limit if Redis unavailable

### Planned Improvements
1. Advanced fraud detection
2. Device fingerprinting
3. Anomaly detection for checkout patterns
4. Enhanced KYC verification
5. Two-factor authentication

## Emergency Contacts

**Security Issues**: [Add security contact]
**On-Call Engineer**: [Add on-call rotation]
**Escalation Path**: [Define escalation procedure]

## Rollback Plan

If critical security issue discovered:
1. Immediately disable affected endpoints
2. Force logout all users (invalidate all tokens)
3. Roll back to last known good version
4. Investigate root cause
5. Apply fix
6. Re-deploy with testing
7. Post-mortem and documentation

---

**Last Updated**: 2024
**Next Review**: Before production deployment
**Reviewed By**: [Add reviewer name]
