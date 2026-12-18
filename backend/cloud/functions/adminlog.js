'use strict';
/** Append-only audit trail of administrator actions (AdminLog class, master-key only). */
async function logAdmin(admin, action, details = {}) {
  const log = new Parse.Object('AdminLog');
  log.setACL(new Parse.ACL());
  log.set({ admin, action, details });
  await log.save(null, { useMasterKey: true });
}

module.exports = { logAdmin };
