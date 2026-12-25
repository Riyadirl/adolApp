import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { BASE_URL } from '../scr/config';

// Messages = saved conversation with the AdoSupport assistant.
// Peer-to-peer messaging is intentionally excluded: private messaging between
// adolescent users needs moderation/safeguarding design before it is safe to ship.
const MessagesScreen = () => {
    const navigation = useNavigation();
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const load = useCallback(async () => {
        try {
            setError(null);
            const token = await AsyncStorage.getItem('access_token');
            const res = await fetch(`${BASE_URL}/api/chatbot/history/`, { headers: { Authorization: `Bearer ${token}` } });
            const data = await res.json();
            if (res.ok && data.success) setMessages(data.data.messages || []);
            else setError(data.message || 'Could not load messages.');
        } catch (e) { setError('Network error: could not reach the server.'); }
        finally { setLoading(false); }
    }, []);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    if (loading) return (<View style={styles.centered}><ActivityIndicator size="large" color="#059BDE" /><Text style={styles.muted}>Loading messages...</Text></View>);
    return (
        <View style={styles.container}>
            <Text style={styles.header}>Messages</Text>
            <TouchableOpacity style={styles.chatBtn} onPress={() => navigation.navigate('Main', { screen: 'Chatbot' })}>
                <Icon name="message-square" size={18} color="#fff" />
                <Text style={styles.chatBtnText}>Talk to the AdoSupport assistant</Text>
            </TouchableOpacity>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <FlatList data={messages} keyExtractor={(item) => String(item.id)}
                ListEmptyComponent={<Text style={styles.muted}>No conversation yet. Ask the assistant a health question and it will be saved here.</Text>}
                renderItem={({ item }) => (
                    <View style={[styles.bubble, item.sender === 'user' ? styles.userBubble : styles.botBubble]}>
                        <Text style={styles.sender}>{item.sender === 'user' ? 'You' : 'AdoSupport'}</Text>
                        <Text style={styles.text}>{item.content}</Text>
                    </View>
                )} />
        </View>
    );
};
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#E8F9FF', padding: 16 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#E8F9FF' },
    header: { fontSize: 24, fontWeight: '700', color: '#333', marginBottom: 12 },
    chatBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#059BDE', borderRadius: 12, padding: 14, marginBottom: 14 },
    chatBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
    bubble: { borderRadius: 14, padding: 12, marginBottom: 10, maxWidth: '92%' },
    userBubble: { backgroundColor: '#D6F0FF', alignSelf: 'flex-end' },
    botBubble: { backgroundColor: '#fff', alignSelf: 'flex-start' },
    sender: { fontSize: 12, fontWeight: '700', color: '#059BDE', marginBottom: 3 },
    text: { fontSize: 14, color: '#333', lineHeight: 20 },
    muted: { color: '#777', textAlign: 'center', marginTop: 16 },
    error: { color: 'red', marginBottom: 10 },
});
export default MessagesScreen;
