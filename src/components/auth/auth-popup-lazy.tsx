"use client";

import dynamic from "next/dynamic";

// Only logged-out visitors render it, so signed-in users never download the sign-in forms.
const AuthPopup = dynamic(() => import("./auth-popup"));

export default AuthPopup;
