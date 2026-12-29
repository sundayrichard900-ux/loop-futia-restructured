import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import * as Linking from 'expo-linking';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../../lib/auth';
const ORANGE = '#F05A28';
export default function SignUpScreen() {
  const { signUp } = useAuth();
  React.useEffect(() => {
    console.log('[LOOP AUTH REDIRECT]', Linking.createURL(
        'callback',
        Constants.executionEnvironment === ExecutionEnvironment.StoreClient
          ? { scheme: 'exp' }
          : undefined
      ));
  }, []);
  const [name,setName]=useState(''); const [username,setUsername]=useState(''); const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [notice,setNotice]=useState('');
  const submit=async()=>{
    const n=name.trim(), u=username.trim().toLowerCase(), e=email.trim().toLowerCase();
    if(n.length<1||n.length>60){setError('Enter a name between 1 and 60 characters.');return;}
    if(!/^[a-z0-9_]{3,24}$/.test(u)){setError('Username must be 3–24 characters: lowercase letters, numbers or underscores.');return;}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)){setError('Enter a valid email address.');return;}
    if(password.length<8){setError('Use a password with at least 8 characters.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const redirectUrl = Linking.createURL('callback');
      console.log('[LOOP AUTH REDIRECT]', redirectUrl);
      const result=await signUp({email:e,password,options:{data:{display_name:n,username:u},emailRedirectTo: redirectUrl}});
      if(result.needsEmailConfirmation)setNotice('Check your email for the confirmation link. Open it on this device, then return to LOOP.');
      else router.replace('/');
    }catch(err:any){setError(err?.message||'Account creation failed. Please try again.');}finally{setBusy(false);}
  };
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS==='ios'?'padding':undefined}><StatusBar style="dark"/><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <View style={s.mark}><Text style={s.markText}>L</Text></View><Text style={s.brand}>loop.</Text><Text style={s.heading}>Create your account</Text><Text style={s.copy}>Start with your account details. FUTIA enrollment verification is a separate step.</Text>
    <Text style={s.label}>Full name</Text><TextInput value={name} onChangeText={setName} style={s.input} placeholder="Your name" placeholderTextColor="#89919D" autoCapitalize="words" maxLength={60}/>
    <Text style={s.label}>Username</Text><TextInput value={username} onChangeText={v=>setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g,''))} style={s.input} placeholder="e.g. rix_udo" placeholderTextColor="#89919D" autoCapitalize="none" maxLength={24}/><Text style={s.hint}>3–24 characters. Letters, numbers and underscores.</Text>
    <Text style={s.label}>Email address</Text><TextInput value={email} onChangeText={setEmail} style={s.input} placeholder="you@example.com" placeholderTextColor="#89919D" autoCapitalize="none" keyboardType="email-address" autoComplete="email"/>
    <Text style={s.label}>Password</Text><TextInput value={password} onChangeText={setPassword} style={s.input} placeholder="At least 8 characters" placeholderTextColor="#89919D" secureTextEntry autoComplete="new-password"/>
    {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}{!!notice&&<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}
    <Pressable onPress={submit} disabled={busy} style={[s.button,busy&&s.disabled]}>{busy?<ActivityIndicator color="#fff"/>:<Text style={s.buttonText}>Create account</Text>}</Pressable>
    <View style={s.footer}><Text style={s.muted}>Already registered? </Text><Link href="/(auth)/sign-in" style={s.link}>Sign in</Link></View>
  </ScrollView></KeyboardAvoidingView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#F7F5F0'},content:{flexGrow:1,justifyContent:'center',paddingHorizontal:26,paddingVertical:34},mark:{width:42,height:42,borderRadius:12,backgroundColor:ORANGE,alignItems:'center',justifyContent:'center',marginBottom:12},markText:{color:'#fff',fontSize:25,fontWeight:'900'},brand:{color:'#172033',fontSize:21,fontWeight:'900'},heading:{color:'#172033',fontSize:27,fontWeight:'800',marginTop:30},copy:{color:'#647084',fontSize:13,lineHeight:20,marginTop:7,marginBottom:18},label:{color:'#273244',fontSize:13,fontWeight:'700',marginBottom:7,marginTop:13},input:{height:50,borderWidth:1,borderColor:'#DCE1E7',borderRadius:10,backgroundColor:'#fff',paddingHorizontal:14,color:'#172033',fontSize:14},hint:{color:'#89919D',fontSize:11,marginTop:6},error:{color:'#B42318',fontSize:13,lineHeight:19,marginTop:13},notice:{color:'#176B54',backgroundColor:'#E8F4EF',borderRadius:9,padding:12,fontSize:13,lineHeight:19,marginTop:13},button:{height:52,backgroundColor:ORANGE,borderRadius:10,alignItems:'center',justifyContent:'center',marginTop:23},disabled:{opacity:.65},buttonText:{color:'#fff',fontSize:15,fontWeight:'800'},footer:{flexDirection:'row',justifyContent:'center',marginTop:24},muted:{color:'#647084',fontSize:13},link:{color:ORANGE,fontSize:13,fontWeight:'800'}});
