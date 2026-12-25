import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    FlatList,
    StyleSheet,
    RefreshControl,
    TouchableOpacity,
    useColorScheme,
    StatusBar,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../scr/config';

const AllOrdersScreen = () => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const navigation = useNavigation();

    const [refreshing, setRefreshing] = useState(false);
    const [orders, setOrders] = useState([]);

    const loadOrders = useCallback(async () => {
        try {
            const token = await AsyncStorage.getItem('access_token');
            const res = await fetch(`${BASE_URL}/api/orders/`, { headers: { Authorization: `Bearer ${token}` } });
            const data = await res.json();
            if (res.ok && data.success) setOrders(data.data.orders || []);
        } catch (e) { /* keep current list offline */ }
        finally { setRefreshing(false); }
    }, []);

    useFocusEffect(useCallback(() => { loadOrders(); }, [loadOrders]));

    const onRefresh = useCallback(() => { setRefreshing(true); loadOrders(); }, [loadOrders]);

    const renderOrder = ({ item }) => (
        <TouchableOpacity onPress={() => navigation.navigate('Orders', { order: item })}
            style={[styles.card, { backgroundColor: isDark ? '#1e1e1e' : '#fff' }]}>
            <Text style={[styles.text, { color: isDark ? '#fff' : '#111' }]}>🆔 Order ID: {item.id}</Text>
            <Text style={[styles.text, { color: isDark ? '#bbb' : '#444' }]}>📦 Status: {item.status}</Text>
            <Text style={[styles.text, { color: isDark ? '#0f0' : '#007700' }]}>💰 Total: ${Number(item.total).toFixed(2)}</Text>
        </TouchableOpacity>
    );

    return (
        <View style={[styles.container, { backgroundColor: isDark ? '#121212' : '#E8F9FF' }]}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.navigate('Main', { screen: "Profile" })}>
                    <Icon name="arrow-left" size={24} color={isDark ? '#fff' : '#000'} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>All Orders</Text>
                <View style={{ width: 24 }} /> {/* Spacer for alignment */}
            </View>
            <View>
                <FlatList
                    data={orders}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={renderOrder}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#059BDE" />
                    }
                    contentContainerStyle={{ padding: 16 }}
                    ListEmptyComponent={<Text style={[styles.text, { color: isDark ? '#bbb' : '#444', textAlign: 'center', marginTop: 30 }]}>No orders yet. Add a product from the Store and check out.</Text>}
                />
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        justifyContent: 'space-between',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    card: {
        padding: 18,
        borderRadius: 12,
        marginBottom: 14,
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 6,
    },
    text: {
        fontSize: 15,
        marginBottom: 6,
    },
});

export default AllOrdersScreen;
