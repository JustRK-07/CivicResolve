import { Text, View, TextInput } from "react-native";
import { useState, useEffect } from "react";
import { health } from "@civic/contracts";
import { welcome, teal } from "@civic/design";
export default function Home() {
  const [status, set] = useState("Connecting");
  useEffect(() => {
    void health(process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:8741").then(
      set,
    );
  }, []);
  return (
    <View style={{ padding: 48 }}>
      <Text style={{ color: teal }}>CivicResolve · {status}</Text>
      <Text>{welcome.mr}</Text>
      <TextInput placeholder="Write a complaint" />
    </View>
  );
}
