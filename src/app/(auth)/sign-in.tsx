import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../../lib/auth';

const ORANGE = '#F05A28';
export default function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) { setError('Enter your email address and password.'); return; }
    setBusy(true); setError('');
    try { await signIn({ email: cleanEmail, password }); router.replace('/'); }
    catch (e: any) { setError(e?.message || 'Sign in failed. Check your details and try again.'); }
    finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.mark}><Text style={s.markText}>L</Text></View>
        <Text style={s.brand}>loop.</Text>
        <Text style={s.heading}>Welcome back</Text>
        <Text style={s.copy}>Sign in to continue to your FUTIA community.</Text>
        <Text style={s.label}>Email address</Text>
        <TextInput value={email} onChangeText={setEmail} style={s.input} placeholder="you@example.com" placeholderTextColor="#89919D" autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <Text style={s.label}>Password</Text>
        <TextInput value={password} onChangeText={setPassword} style={s.input} placeholder="Enter your password" placeholderTextColor="#89919D" secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
        <Link href="/(auth)/forgot-password" style={s.forgot}>Forgot password?</Link>
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <Pressable onPress={submit} disabled={busy} style={[s.button, busy && s.disabled]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Sign in</Text>}</Pressable>
        <View style={s.footer}><Text style={s.muted}>New to LOOP? </Text><Link href="/(auth)/sign-up" style={s.link}>Create an account</Link></View>
        <Text style={s.note}>LOOP is for currently enrolled FUTIA students. Account creation does not replace student verification.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({ screen:{flex:1,backgroundColor:'#F7F5F0'},content:{flexGrow:1,justifyContent:'center',paddingHorizontal:26,paddingVertical:40},mark:{width:42,height:42,borderRadius:12,backgroundColor:ORANGE,alignItems:'center',justifyContent:'center',marginBottom:12},markText:{color:'#fff',fontSize:25,fontWeight:'900'},brand:{color:'#172033',fontSize:21,fontWeight:'900'},heading:{color:'#172033',fontSize:28,fontWeight:'800',marginTop:38},copy:{color:'#647084',fontSize:14,lineHeight:21,marginTop:8,marginBottom:30},label:{color:'#273244',fontSize:13,fontWeight:'700',marginBottom:8,marginTop:15},input:{height:52,borderWidth:1,borderColor:'#DCE1E7',borderRadius:10,backgroundColor:'#fff',paddingHorizontal:14,color:'#172033',fontSize:15},forgot:{color:ORANGE,fontSize:13,fontWeight:'700',alignSelf:'flex-end',marginTop:13},error:{color:'#B42318',fontSize:13,lineHeight:19,marginTop:15},button:{height:52,backgroundColor:ORANGE,borderRadius:10,alignItems:'center',justifyContent:'center',marginTop:25},disabled:{opacity:.65},buttonText:{color:'#fff',fontSize:15,fontWeight:'800'},footer:{flexDirection:'row',justifyContent:'center',marginTop:26},muted:{color:'#647084',fontSize:13},link:{color:ORANGE,fontSize:13,fontWeight:'800'},note:{color:'#89919D',textAlign:'center',fontSize:11,lineHeight:17,marginTop:30} });
