'use strict';

function requireJsonObject(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Request body must be a valid JSON object.' });
    }
  }
  return next();
}

function validateUuidParam(paramName = 'id') {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return (req, res, next) => {
    const val = req.params[paramName];
    if (!val || !uuidRegex.test(val)) {
      return res.status(400).json({ error: `Invalid ${paramName} identifier.` });
    }
    return next();
  };
}

module.exports = { requireJsonObject, validateUuidParam };