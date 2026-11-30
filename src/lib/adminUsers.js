import { supabase } from "./supabase";

// Panggil Edge Function admin-users (hanya berhasil untuk admin)
export const callAdminUsers = async (body) => {
  const { data, error } = await supabase.functions.invoke("admin-users", { body });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch { /* abaikan */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
};
