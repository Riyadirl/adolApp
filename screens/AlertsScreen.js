import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { BASE_URL } from '../scr/config';

// Alerts = backend notifications (welcome, comments on your posts, orders, consent changes).
const AlertsScreen = () => {
    const [alerts, setAlerts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const load = useCallback(async () => {
        try {
            setError(null);
            const token = await AsyncStorage.getItem('access_token');
            const res = await fetch(`${BASE_URL}/api/notifications/`, { headers: { Authorization: `Bearer ${token}` } });
            const data = await res.json();
            if (res.ok && data.success) setAlerts(data.data.notifications || []);
            else setError(data.message || 'Could not load alerts.');
        } catch (e) { setError('Network error: could not reach the server.'); }
        finally { setLoading(false); setRefreshing(false); }
    }, []);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    const markRead = async (item) => {
        if (item.is_read) return;
        setAlerts((prev) => prev.map((a) => (a.id === item.id ? { ...a, is_read: true } : a)));
        try {
            const token = await AsyncStorage.getItem('access_token');
            await fetch(`${BASE_URL}/api/notifications/${item.id}/read/`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
        } catch (e) {}
    };
    if (loading) return (<View style={styles.centered}><ActivityIndicator size="large" color="#059BDE" /><Text style={styles.muted}>Loading alerts...</Text></View>);
    return (
        <View style={styles.container}>
            <Text style={styles.header}>Alerts</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <FlatList data={alerts} keyExtractor={(item) => String(item.id)}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
                ListEmptyComponent={<Text style={styles.muted}>No alerts yet. Comments on your posts and order updates will appear here.</Text>}
                renderItem={({ item }) => (
                    <TouchableOpacity style={[styles.card, !item.is_read && styles.unread]} onPress={() => markRead(item)}>
                        <Icon name={item.type === 'order' ? 'shopping-bag' : item.type === 'comment' ? 'message-circle' : 'bell'} size={20} color="#059BDE" style={{ marginRight: 10 }} />
                        <View style={{ flex: 1 }}>
                            <Text style={styles.title}>{item.title}</Text>
                            {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
                            <Text style={styles.date}>{new Date(item.created_at).toLocaleString()}</Text>
                        </View>
                        {!item.is_read && <View style={styles.dot} />}
                    </TouchableOpacity>
                )} />
        </View>
    );
};
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#E8F9FF', padding: 16 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#E8F9FF' },
    header: { fontSize: 24, fontWeight: '700', color: '#333', marginBottom: 14 },
    card: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10 },
    unread: { borderLeftWidth: 4, borderLeftColor: '#059BDE' },
    title: { fontSize: 15, fontWeight: '700', color: '#222' },
    body: { fontSize: 14, color: '#444', marginTop: 3 },
    date: { fontSize: 12, color: '#888', marginTop: 5 },
    dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#E85598', marginTop: 4 },
    muted: { color: '#777', textAlign: 'center', marginTop: 16 },
    error: { color: 'red', marginBottom: 10 },
});
export default AlertsScreen;
