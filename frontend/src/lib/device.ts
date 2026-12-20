export const deviceId = () => {
  let id = localStorage.getItem("tide-device");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("tide-device", id); }
  return id;
};
