const asyncHandler = require('../utils/asyncHandler');
const pushService = require('../services/pushService');

const getPublicKey = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    data: pushService.getPublicKey(),
  });
});

const getStatus = asyncHandler(async (req, res) => {
  const status = pushService.getPushConfigStatus();
  const devices = await pushService.listUserDevices(req.user._id);
  res.status(200).json({
    success: true,
    data: {
      ...status,
      registeredDevicesCount: devices.length,
    },
  });
});

const listDevices = asyncHandler(async (req, res) => {
  const devices = await pushService.listUserDevices(req.user._id);
  res.status(200).json({
    success: true,
    data: devices,
  });
});

const subscribe = asyncHandler(async (req, res) => {
  const sub = await pushService.subscribeDevice(
    req.user._id,
    req.body,
    req.headers['user-agent'] || ''
  );
  res.status(201).json({
    success: true,
    message: 'Device registered for background Web Push notifications.',
    data: sub,
  });
});

const unsubscribeDevice = asyncHandler(async (req, res) => {
  await pushService.revokeDevice(req.user._id, req.params.id);
  res.status(200).json({
    success: true,
    message: 'Push subscription removed.',
  });
});

const unsubscribeEndpoint = asyncHandler(async (req, res) => {
  await pushService.revokeByEndpoint(req.user._id, req.body.endpoint);
  res.status(200).json({
    success: true,
    message: 'Current device unsubscribed from push notifications.',
  });
});

const sendTest = asyncHandler(async (req, res) => {
  const result = await pushService.sendTestPush(req.user._id);
  res.status(200).json({
    success: true,
    message: `Test notification dispatched to ${result.sent} device(s).`,
    data: result,
  });
});

module.exports = {
  getPublicKey,
  getStatus,
  listDevices,
  subscribe,
  unsubscribeDevice,
  unsubscribeEndpoint,
  sendTest,
};
